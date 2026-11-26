// src/inference/gateway.ts
// THE ONLY DOOR TO THE CLOUD. It has no parameter that accepts a raw document.
// Every call must present an approval bound to the exact sanitized payload.

import type {
  Approval,
  AuditEvent,
  CapabilityStatus,
  InferenceSource,
  Run,
  SanitizedPayload,
} from "@/src/domain/types";
import { newId } from "@/src/domain/ids";
import { systemClock, type Clock } from "@/src/domain/clock";
import { err, ok, type Result, type AppError } from "@/src/domain/result";
import { verifyApproval } from "@/src/domain/approval";
import { decide } from "@/src/inference/router";
import { appFailure, toErrorCode, type ErrorCode } from "@/src/inference/errors";
import { CLOUD_ANALYSIS_SYSTEM, CLOUD_TASK_PROMPTS, PROMPT_VERSION, type CloudTask } from "@/src/inference/prompts";
import { composePrompt } from "@/src/domain/payload";
import { runApprovedCloud } from "@/src/inference/adapter";
import { getConfig } from "@/src/inference/config";
import { verifyApprovalOnServer, type ApprovalVerificationArgs } from "@/src/inference/approvalVerifier";
import { scanText } from "@/src/privacy/scanner";

export interface CloudResult {
  text: string;
  observedSource: InferenceSource;
  latencyMs: number;
  requestId?: string;
  /** Non-fatal integrity findings, shown in the UI. Output is never auto-reidentified. */
  warnings: string[];
}

export interface InferenceExecutor {
  execute(args: {
    mode: "only_in_cloud";
    prompt: string;
    systemInstruction: string;
  }): Promise<{ text: string; observedSource: InferenceSource; latencyMs: number }>;
}

export interface AuditSink {
  append(event: Omit<AuditEvent, "id" | "at"> & { id?: string; at?: number }): Promise<unknown>;
}

export interface GatewayDeps {
  caps: CapabilityStatus;
  runs: { append(run: Run): Promise<void> };
  audit: AuditSink;
  approvals?: { markUsed(id: string, at: number): Promise<void> };
  /** Injected verifier in tests; defaults to the backend boundary when enabled. */
  approvalVerifier?: (args: ApprovalVerificationArgs) => Promise<{ ok: boolean; reason?: string }>;
  executor?: InferenceExecutor;
  clock?: Clock;
  documentId?: string;
  /** Shared lifecycle context propagated to the run record and audit events. */
  requestContext?: {
    requestId: string;
    policy?: string;
    findingsCount?: number;
    redactionCount?: number;
    approved?: boolean;
  };
}

const defaultExecutor: InferenceExecutor = {
  async execute({ prompt, systemInstruction }) {
    const result = await runApprovedCloud(prompt, systemInstruction);
    return { text: result.text, observedSource: result.observedSource, latencyMs: result.latencyMs };
  },
};

function reasonToCode(reason: string): ErrorCode {
  switch (reason) {
    case "expired":
    case "approval_expired": return "approval_expired";
    case "used":
    case "approval_used": return "approval_used";
    case "revoked":
    case "approval_revoked": return "approval_revoked";
    case "revision-mismatch":
    case "approval_revision_mismatch": return "approval_revision_mismatch";
    case "hash-mismatch":
    case "approval_hash_mismatch": return "approval_hash_mismatch";
    case "cloud_requires_approved_payload": return "cloud_requires_approved_payload";
    case "prefer_modes_can_leave_device": return "prefer_modes_can_leave_device";
    case "local_model_not_available": return "local_model_not_available";
    case "local_model_downloading": return "local_model_downloading";
    case "app_check_failed": return "app_check_failed";
    case "cloud_killed": return "cloud_killed";
    case "payload_too_large": return "payload_too_large";
    default: return "unknown";
  }
}

/**
 * Synchronous single-use lock. `markUsed` is async, so two rapid clicks could both
 * pass the async approval check before either write lands. This set closes that window.
 */
const consumedApprovals = new Set<string>();

/** Test-only helper: clears the in-process replay lock between cases. */
export function resetApprovalLocks(): void {
  consumedApprovals.clear();
}

function lifecycleFields(deps: GatewayDeps): Partial<Run> {
  const c = deps.requestContext;
  if (!c) return {};
  return {
    requestId: c.requestId,
    privacyPolicy: c.policy,
    findingsCount: c.findingsCount,
    redactionCount: c.redactionCount,
    approved: c.approved,
  };
}

function lifecycleMeta(deps: GatewayDeps): Record<string, string | number | boolean> {
  const c = deps.requestContext;
  if (!c) return {};
  const out: Record<string, string | number | boolean> = { requestId: c.requestId };
  if (c.policy) out.policy = c.policy;
  if (c.findingsCount !== undefined) out.findings = c.findingsCount;
  if (c.redactionCount !== undefined) out.redactions = c.redactionCount;
  if (c.approved !== undefined) out.approved = c.approved;
  return out;
}

export interface CloudRunArgs {
  approval: Approval;
  payload: SanitizedPayload;
  currentRevision: number;
  task: CloudTask;
  deps: GatewayDeps;
}

/**
 * Verify, gate, dispatch and observe a cloud run. Nothing leaves the browser
 * unless the approval binds byte-for-byte to this payload.
 */
export async function runCloudAnalysis(args: CloudRunArgs): Promise<Result<CloudResult>> {
  const { approval, payload, currentRevision, deps } = args;
  const systemInstruction = `${CLOUD_ANALYSIS_SYSTEM}\n\nTASK: ${CLOUD_TASK_PROMPTS[args.task]}`;
  const clock = deps.clock ?? systemClock;
  const now = clock.now();
  const executor = deps.executor ?? defaultExecutor;

  const block = async (code: ErrorCode, status: Run["status"] = "blocked"): Promise<Result<CloudResult>> => {
    const failure = appFailure(code);
    const run: Run = {
      id: newId("run"),
      ...lifecycleFields(deps),
      policy: "approved-hybrid",
      observedMode: "unknown",
      status,
      createdAt: now,
      task: "cloud_analysis",
      requestedMode: "only_in_cloud",
      observedSource: "UNKNOWN",
      payloadHash: approval.payloadHash,
      approvalId: approval.id,
      inputChars: payload.document.length,
      errorCode: code,
      documentId: deps.documentId ?? approval.documentId,
    };
    await deps.runs.append(run);
    await deps.audit.append({
      id: newId("audit"),
      type: status === "untrusted" ? "untrusted-run" : "blocked-transmission",
      severity: status === "untrusted" ? "danger" : "warning",
      message: failure.message,
      at: now,
      documentId: deps.documentId ?? approval.documentId,
      runId: run.id,
      meta: { code, requestedMode: "only_in_cloud", status, ...lifecycleMeta(deps) },
    });
    return err(failure);
  };

  if (payload.document.length > getConfig().maxPayloadChars) {
    return block("payload_too_large");
  }

  if (consumedApprovals.has(approval.id)) return block("approval_used");

  const check = await verifyApproval(payload, approval, currentRevision, {
    now,
    documentId: deps.documentId ?? approval.documentId,
  });
  if (!check.ok) return block(reasonToCode(check.reason ?? "unknown"));

  // Re-check after the async verification: a concurrent caller may have claimed it.
  if (consumedApprovals.has(approval.id)) return block("approval_used");

  // Second boundary: the backend independently verifies and consumes the approval
  // before any prompt is dispatched. Frontend approval state is never trusted alone.
  const verifier = deps.approvalVerifier ?? (getConfig().enableBackend ? verifyApprovalOnServer : null);
  if (verifier) {
    const verified = await verifier({
      id: approval.id,
      payloadHash: approval.payloadHash,
      documentRevision: currentRevision,
      at: now,
    });
    if (!verified.ok) return block(reasonToCode(verified.reason ?? "unknown"));
  }

  const decision = decide({
    mode: "only_in_cloud",
    sensitivity: "sanitized_approved",
    caps: deps.caps,
    approval: {
      usedAt: approval.usedAt,
      revokedAt: approval.revokedAt,
      expiresAt: approval.expiresAt,
    },
    now,
    killCloudRuns: getConfig().killCloudRuns,
  });
  if (!decision.go) return block(reasonToCode(decision.reason));

  // Claim synchronously BEFORE any further await, then persist. A stalled request
  // cannot be replayed and a failed call requires a new approval (INV-13).
  consumedApprovals.add(approval.id);
  approval.usedAt = now;
  if (deps.approvals) await deps.approvals.markUsed(approval.id, now);

  let outcome: Awaited<ReturnType<InferenceExecutor["execute"]>>;
  try {
    outcome = await executor.execute({
      mode: "only_in_cloud",
      prompt: composePrompt(payload),
      systemInstruction,
    });
  } catch (error) {
    const code = toErrorCode(error);
    // Failed calls require a NEW approval. Never retry with different content.
    const run: Run = {
      id: newId("run"),
      ...lifecycleFields(deps),
      policy: "approved-hybrid",
      observedMode: "unknown",
      status: "failed",
      createdAt: now,
      task: "cloud_analysis",
      requestedMode: "only_in_cloud",
      observedSource: "UNKNOWN",
      payloadHash: approval.payloadHash,
      approvalId: approval.id,
      inputChars: payload.document.length,
      errorCode: code,
      documentId: deps.documentId ?? approval.documentId,
    };
    await deps.runs.append(run);
    await deps.audit.append({
      id: newId("audit"),
      type: "inference",
      severity: "danger",
      message: appFailure(code).message,
      at: now,
      documentId: deps.documentId ?? approval.documentId,
      runId: run.id,
      meta: { code, requestedMode: "only_in_cloud", status: "failed", ...lifecycleMeta(deps) },
    });
    return err(appFailure(code));
  }

  if (outcome.observedSource !== "IN_CLOUD") {
    // INV-21/22: an unverified source means the output is discarded.
    return block("unverified_source", "untrusted");
  }

  // Post-checks (Backend.md §10): placeholder integrity and an output leak scan.
  // These are warnings, not reasons to trust an unverified source (already excluded).
  const issued = new Set(payload.document.match(/\[[A-Z]+_\d+\]/g) ?? []);
  const unknownPlaceholders = Array.from(
    new Set((outcome.text.match(/\[[A-Z]+_\d+\]/g) ?? []).filter((token) => !issued.has(token))),
  );
  const outputFindings = scanText(outcome.text).length;
  const warnings: string[] = [];
  if (unknownPlaceholders.length > 0) {
    warnings.push(`The response used placeholders we did not issue: ${unknownPlaceholders.join(", ")}. They were left unchanged.`);
  }
  if (outputFindings > 0) {
    warnings.push(`The response contains ${outputFindings} pattern(s) that look sensitive. Review it before sharing.`);
  }

  const run: Run = {
    id: newId("run"),
    policy: "approved-hybrid",
    observedMode: "cloud",
    status: "succeeded",
    durationMs: outcome.latencyMs,
    latencyMs: outcome.latencyMs,
    createdAt: now,
    task: "cloud_analysis",
    requestedMode: "only_in_cloud",
    observedSource: "IN_CLOUD",
    model: getConfig().cloudModel || "sdk-default",
    payloadHash: approval.payloadHash,
    approvalId: approval.id,
    inputChars: payload.document.length,
    outputChars: outcome.text.length,
    documentId: deps.documentId ?? approval.documentId,
  };
  await deps.runs.append(run);
  await deps.audit.append({
    id: newId("audit"),
    type: "inference",
    severity: "success",
    message: "Cloud analysis completed on the approved sanitized payload.",
    at: now,
    documentId: deps.documentId ?? approval.documentId,
    runId: run.id,
    meta: {
      requestedMode: "only_in_cloud",
      observedSource: "IN_CLOUD",
      status: "succeeded",
      payloadHash: approval.payloadHash,
      inputChars: payload.document.length,
      promptVersion: PROMPT_VERSION,
      task: args.task,
      ...lifecycleMeta(deps),
      outputFindings,
      unknownPlaceholders: unknownPlaceholders.length,
    },
  });

  return ok({
    text: outcome.text,
    observedSource: outcome.observedSource,
    latencyMs: outcome.latencyMs,
    warnings,
    requestId: deps.requestContext?.requestId,
  });
}

export function unknownFailure(error: unknown): AppError {
  return appFailure(toErrorCode(error));
}
