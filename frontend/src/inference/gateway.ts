// src/inference/gateway.ts
// THE ONLY DOOR TO THE CLOUD. It has no parameter that accepts a raw document.
// Every call must present an approval bound to the exact sanitized payload.

import type {
  Approval,
  AuditEvent,
  AuditEventType,
  CapabilityStatus,
  FindingCategory,
  InferenceModeId,
  InferenceSource,
  PrivacyPolicyConfig,
  Run,
  RunStatus,
  SanitizedPayload,
  Sensitivity,
  TaskType,
} from "@/src/domain/types";
import { newId } from "@/src/domain/ids";
import { systemClock, type Clock } from "@/src/domain/clock";
import { err, ok, type Result, type AppError } from "@/src/domain/result";
import { verifyApproval } from "@/src/domain/approval";
import { decidePolicy, allowedModes, type PrivacyPolicy } from "@/src/domain/policy";
import { evaluateCloudGate } from "@/src/privacy/policy";
import { decide } from "@/src/inference/router";
import { executeInference } from "@/src/inference/adapter";
import { isAppCheckConfigured, probeAppCheckStatus } from "@/src/inference/firebaseClient";
import { appFailure, toErrorCode, extractTimeoutDetail, type ErrorCode } from "@/src/inference/errors";
import { CLOUD_ANALYSIS_SYSTEM, CLOUD_TASK_PROMPTS, PROMPT_VERSION, type CloudTask } from "@/src/inference/prompts";
import { composePrompt } from "@/src/domain/payload";
import { runApprovedCloud } from "@/src/inference/adapter";
import { getConfig, timeoutForTask } from "@/src/inference/config";
import { verifyApprovalOnServer, type ApprovalVerificationArgs } from "@/src/inference/approvalVerifier";
import { acquireApprovalGate, resetApprovalGates } from "@/src/inference/approvalLock";
import { scanText } from "@/src/privacy/scanner";

export interface CloudResult {
  text: string;
  observedSource: InferenceSource;
  latencyMs: number;
  requestId?: string;
  /** True when a PREFER_* mode executed on the other source. */
  fallback?: boolean;
  /** Non-fatal integrity findings, shown in the UI. Output is never auto-reidentified. */
  warnings: string[];
}

export interface InferenceExecutor {
  execute(args: {
    mode: InferenceModeId;
    prompt: string;
    systemInstruction: string;
  }): Promise<{ text: string; observedSource: InferenceSource; latencyMs: number }>;
}

export interface AuditSink {
  append(event: Omit<AuditEvent, "id" | "at"> & { id?: string; at?: number }): Promise<unknown>;
}

export interface GatewayDeps {
  caps: CapabilityStatus;
  /**
   * Verdict for THIS dispatch, not the capability snapshot from page load.
   * Tests inject it; production uses a forced App Check probe.
   */
  appCheckVerifier?: () => Promise<"token_ok" | "token_failed" | "unknown">;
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
  async execute({ mode, prompt, systemInstruction }) {
    const result = await runApprovedCloud(prompt, systemInstruction, mode);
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
    case "user_gesture_required": return "user_gesture_required";
    case "on_device_context_limit": return "on_device_context_limit";
    case "on_device_multiturn_unsupported": return "on_device_multiturn_unsupported";
    default: return "unknown";
  }
}

/**
 * Single-use marker. The set is checked and written synchronously, and the whole
 * check → verify → claim window is serialized per approval by `acquireApprovalGate`,
 * because `markUsed` is async and two rapid clicks could otherwise both get here.
 */
const consumedApprovals = new Set<string>();

/** Test-only helper: clears the in-process replay lock between cases. */
export function resetApprovalLocks(): void {
  consumedApprovals.clear();
  resetApprovalGates();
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
  /** User-selected inference preference; defaults to ONLY_IN_CLOUD. */
  mode?: InferenceModeId;
}

/**
 * Verify, gate, dispatch and observe a cloud run. Nothing leaves the browser
 * unless the approval binds byte-for-byte to this payload.
 */
export async function runCloudAnalysis(args: CloudRunArgs): Promise<Result<CloudResult>> {
  const { approval, payload, currentRevision, deps } = args;
  const mode = args.mode ?? "only_in_cloud";
  const systemInstruction = `${CLOUD_ANALYSIS_SYSTEM}\n\nTASK: ${CLOUD_TASK_PROMPTS[args.task]}`;
  const clock = deps.clock ?? systemClock;
  const now = clock.now();
  const executor = deps.executor ?? defaultExecutor;
  const traceContext = deps.requestContext;
  const emitTrace = async (type: AuditEventType, meta: Record<string, string | number | boolean>): Promise<void> => {
    // Unit tests inject a raw executor without a lifecycle context; production
    // Workspace runs always provide one.
    if (!traceContext) return;
    await emitLifecycle(deps.audit, type, traceContext.requestId, meta, now);
  };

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
      requestedMode: mode,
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
      meta: { code, requestedMode: mode, status, ...lifecycleMeta(deps) },
    });
    return err(failure);
  };

  if (payload.document.length > getConfig().maxPayloadChars) {
    return block("payload_too_large");
  }

  // Serialize the entire check → verify → claim window per approval. Every step
  // below is async, so without this two concurrent runs both pass the use check
  // and both claim right before dispatch. The gate is released BEFORE the model
  // call, so a replay is rejected immediately rather than queueing behind a
  // request that can take up to 45s.
  const gate = await acquireApprovalGate(approval.id);
  try {
    if (consumedApprovals.has(approval.id)) return await block("approval_used");

    const check = await verifyApproval(payload, approval, currentRevision, {
      now,
      documentId: deps.documentId ?? approval.documentId,
    });
    if (!check.ok) return await block(reasonToCode(check.reason ?? "unknown"));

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
      if (!verified.ok) return await block(reasonToCode(verified.reason ?? "unknown"));
    }

    // The capability report is a one-shot snapshot from page load. A transient
    // failure in that probe used to veto every cloud run on the page, with zero
    // network calls and no way to recover without a reload. Re-attest for this
    // dispatch and feed the fresh verdict into the SAME router check — the
    // fail-closed rule is unchanged, only the evidence is current.
    const verifyAppCheck = deps.appCheckVerifier
      ?? (isAppCheckConfigured() ? () => probeAppCheckStatus(true) : null);
    const caps: CapabilityStatus = verifyAppCheck
      ? { ...deps.caps, appCheck: await verifyAppCheck() }
      : deps.caps;

    const decision = decide({
      mode,
      sensitivity: "sanitized_approved",
      caps,
      approval: {
        usedAt: approval.usedAt,
        revokedAt: approval.revokedAt,
        expiresAt: approval.expiresAt,
      },
      now,
      killCloudRuns: getConfig().killCloudRuns,
    });
    if (!decision.go) return await block(reasonToCode(decision.reason));
    await emitTrace("policy-decision", { allow: true, policy: traceContext?.policy ?? "approved-hybrid", mode });
    await emitTrace("approval-recorded", { approved: true });

    // Claim synchronously, while holding the gate, BEFORE any further await. A
    // stalled request cannot be replayed; a failed call needs a new approval (INV-13).
    consumedApprovals.add(approval.id);
    approval.usedAt = now;
    if (deps.approvals) await deps.approvals.markUsed(approval.id, now);
  } finally {
    gate.release();
  }

  await emitTrace("inference-started", { mode });
  let outcome: Awaited<ReturnType<InferenceExecutor["execute"]>>;
  try {
    outcome = await executor.execute({
      mode,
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
      requestedMode: mode,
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
      meta: { code, requestedMode: mode, status: "failed", ...lifecycleMeta(deps) },
    });
    return err(appFailure(code));
  }

  await emitTrace("source-observed", { source: outcome.observedSource, mode });
  if (outcome.observedSource === "UNKNOWN"
    || (mode === "only_in_cloud" && outcome.observedSource !== "IN_CLOUD")) {
    // INV-21/22: an unverified source means the output is discarded.
    return block("unverified_source", "untrusted");
  }
  const fallback = isFallback(mode, outcome.observedSource);
  if (fallback) await emitTrace("cloud-fallback", { requestedMode: mode, observedSource: outcome.observedSource });

  await emitTrace("result-delivered", { source: outcome.observedSource, outputChars: outcome.text.length });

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
    observedMode: observedModeFor(outcome.observedSource),
    status: "succeeded",
    durationMs: outcome.latencyMs,
    latencyMs: outcome.latencyMs,
    createdAt: now,
    task: "cloud_analysis",
    requestedMode: mode,
    observedSource: outcome.observedSource,
    fallback,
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
      requestedMode: mode,
      observedSource: outcome.observedSource,
      fallback,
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
    fallback,
  });
}

export function unknownFailure(error: unknown): AppError {
  return appFailure(toErrorCode(error));
}

// ---------------------------------------------------------------------------
// Unified request gateway — the single door for EVERY AI request.
// Workspace, Privacy Firewall, Playground and the Inspector Lab all enter here.
// `runCloudAnalysis` above is the approval-specific specialization of this door.
// ---------------------------------------------------------------------------

export interface ModeExecutor {
  execute(args: {
    mode: InferenceModeId;
    prompt: string;
    systemInstruction?: string;
    timeoutMs?: number;
  }): Promise<{ text: string; observedSource: InferenceSource; latencyMs: number }>;
}

const defaultModeExecutor: ModeExecutor = {
  execute: ({ mode, prompt, systemInstruction, timeoutMs }) =>
    executeInference({ mode, prompt, systemInstruction, timeoutMs }),
};

// Dynamic imports keep the domain/inference layers free of a static dependency
// on features while still persisting every request by default (INV-01/13).
const defaultRunSink = {
  append: (run: Run): Promise<unknown> => import("@/src/features/audit").then((m) => m.AuditStore.append(run)),
};
const defaultAuditSink: AuditSink = {
  append: (event) => import("@/src/features/audit").then((m) => m.EventAuditStore.append(event)),
};

/** One metadata-only lifecycle event. All stages share the same request id. */
function emitLifecycle(
  audit: AuditSink,
  type: AuditEventType,
  requestId: string,
  meta: Record<string, string | number | boolean>,
  at: number,
): Promise<unknown> {
  return audit.append({
    type,
    severity: "info",
    message: `${type} · request ${requestId.slice(0, 14)}`,
    at,
    meta: { requestId, ...meta },
  });
}

export interface UnifiedInferenceArgs {
  /** Stable id assigned before any work; propagated to Run + Audit (INV-02/13). */
  requestId: string;
  mode: InferenceModeId;
  task: TaskType;
  /** The exact input passed to the model (raw only for ONLY_ON_DEVICE). */
  text: string;
  sensitivity: Sensitivity;
  policy: PrivacyPolicy;
  /** Required for cloud-capable modes on non-sensitive content. */
  declaredNonSensitive?: boolean;
  findingsCount?: number;
  redactionCount?: number;
  approved?: boolean;
  /** Mandatory-category policy gate (POLICY C). Metadata only. */
  findings?: Array<{ category: FindingCategory; accepted: boolean }>;
  policyConfig?: PrivacyPolicyConfig;
  documentId?: string;
  systemInstruction?: string;
  /** Approval context for an approved cloud run. */
  approval?: { usedAt?: number; revokedAt?: number; expiresAt: number };
  caps: CapabilityStatus;
  /** Fresh App Check verdict for a cloud-capable dispatch (tests inject it). */
  appCheckVerifier?: () => Promise<"token_ok" | "token_failed" | "unknown">;
  /** Overrides the task-derived request budget (tests and exceptional callers). */
  timeoutMs?: number;
  runs?: { append(run: Run): Promise<void> };
  audit?: AuditSink;
  executor?: ModeExecutor;
  clock?: Clock;
}

export interface UnifiedInferenceResult {
  text: string;
  observedSource: InferenceSource;
  latencyMs: number;
  requestId: string;
  /** True when a PREFER_* mode executed on the other source (INV-07/17). */
  fallback: boolean;
  warnings: string[];
}

function runPolicyFor(policy: PrivacyPolicy, mode: InferenceModeId): Run["policy"] {
  return policy === "strict_local" || mode === "only_on_device" ? "local-only" : "approved-hybrid";
}

function observedModeFor(source: InferenceSource): Run["observedMode"] {
  return source === "ON_DEVICE" ? "local" : source === "IN_CLOUD" ? "cloud" : "unknown";
}

function isFallback(mode: InferenceModeId, source: InferenceSource): boolean {
  return (mode === "prefer_on_device" && source === "IN_CLOUD")
    || (mode === "prefer_in_cloud" && source === "ON_DEVICE");
}

/**
 * The single authorized entry point for AI inference. It assigns a request id,
 * runs deterministic privacy preflight, evaluates policy and SDK routing,
 * executes through Firebase AI Logic, verifies the SDK-reported source, and
 * records a complete metadata-only lifecycle in Runs and Audit.
 */
export async function runInferenceRequest(args: UnifiedInferenceArgs): Promise<Result<UnifiedInferenceResult>> {
  const { requestId, mode, task, text, sensitivity, policy } = args;
  const clock = args.clock ?? systemClock;
  const now = clock.now();
  const runs = args.runs ?? defaultRunSink;
  const audit = args.audit ?? defaultAuditSink;
  const executor = args.executor ?? defaultModeExecutor;
  const canLeaveDevice = mode !== "only_on_device";

  const record = async (
    status: RunStatus,
    code: ErrorCode | undefined,
    observedSource: InferenceSource,
    fallback: boolean,
    outputChars?: number,
  ): Promise<void> => {
    const run: Run = {
      id: newId("run"),
      requestId,
      policy: runPolicyFor(policy, mode),
      observedMode: observedModeFor(observedSource),
      status,
      createdAt: now,
      task,
      requestedMode: mode,
      observedSource,
      privacyPolicy: policy,
      findingsCount: args.findingsCount,
      redactionCount: args.redactionCount,
      approved: args.approved,
      fallback,
      documentId: args.documentId,
      inputChars: text.length,
      outputChars,
      errorCode: code,
    };
    await runs.append(run);
    await audit.append({
      type: status === "blocked" ? "blocked-transmission" : status === "untrusted" ? "untrusted-run" : "inference",
      severity: status === "succeeded" ? "success" : status === "failed" ? "danger" : "warning",
      message: status === "succeeded"
        ? `Inference observed ${observedSource} by the SDK.`
        : appFailure(code ?? "unknown").message,
      at: now,
      documentId: args.documentId,
      runId: run.id,
      meta: {
        requestId,
        policy,
        status,
        requestedMode: mode,
        observedSource,
        fallback,
        findings: args.findingsCount ?? 0,
        redactions: args.redactionCount ?? 0,
        approved: Boolean(args.approved),
        ...(code ? { code } : {}),
      },
    });
  };

  const block = async (code: ErrorCode, status: RunStatus = "blocked"): Promise<Result<UnifiedInferenceResult>> => {
    await record(status, code, "UNKNOWN", false);
    return err(appFailure(code));
  };

  const emit = (type: AuditEventType, meta: Record<string, string | number | boolean> = {}): Promise<unknown> =>
    emitLifecycle(audit, type, requestId, meta, now);

  // Persisted lifecycle stage 1: the request exists before any work begins.
  await emit("request-created", { task, mode, policy, inputChars: text.length });

  // 1) Structural validation. Empty input never reaches the SDK.
  if (text.trim().length === 0) return block("empty_input");
  await emit("scan-completed", { findings: args.findingsCount ?? 0, sensitivity });

  // 2) Privacy policy: original content cannot leave the device.
  if (canLeaveDevice) {
    if (!allowedModes(policy).includes(mode)) return block("mode_not_allowed");
    const decision = decidePolicy({
      policy,
      originalPresent: sensitivity === "raw_sensitive",
      sanitized: sensitivity !== "raw_sensitive",
      approved: Boolean(args.approved),
      findingsCount: args.findingsCount,
    });
    if (!decision.allow) {
      return block(decision.requiresApproval ? "cloud_requires_approved_payload" : "policy_gate_failed");
    }
    // ALL prefer_* modes may leave the device. A declaration (or an approved
    // sanitized payload) is mandatory — never inferred from capability (INV-24).
    if (sensitivity !== "sanitized_approved" && !args.declaredNonSensitive) {
      return block("prefer_modes_can_leave_device");
    }
    if (args.policyConfig) {
      const gate = evaluateCloudGate({
        policy: args.policyConfig,
        findings: args.findings ?? [],
        residual: [],
      });
      if (!gate.allowed) return block("policy_gate_failed");
    }
  }

  if (sensitivity !== "raw_sensitive") {
    await emit("sanitized", { redactions: args.redactionCount ?? 0, sensitivity });
  }
  await emit("policy-decision", { allow: true, policy, mode });

  // 3) SDK routing policy: capability, kill switch, App Check, approval.
  // Re-attest for this dispatch when it can leave the device; the page-load
  // capability snapshot is advisory, never a veto on a fresh network failure.
  const verifyAppCheck = args.appCheckVerifier
    ?? (canLeaveDevice && isAppCheckConfigured() ? () => probeAppCheckStatus(true) : null);
  const caps: CapabilityStatus = verifyAppCheck
    ? { ...args.caps, appCheck: await verifyAppCheck() }
    : args.caps;
  const decision = decide({
    mode,
    sensitivity,
    caps,
    approval: args.approval,
    now,
    killCloudRuns: getConfig().killCloudRuns,
  });
  if (!decision.go) return block(reasonToCode(decision.reason));

  if (args.approved) await emit("approval-recorded", { policy, approved: true });

  // 4) Execute through Firebase AI Logic only after every gate has passed.
  await emit("inference-started", { mode });
  let outcome: Awaited<ReturnType<ModeExecutor["execute"]>>;
  try {
    outcome = await executor.execute({
      mode,
      prompt: text,
      systemInstruction: args.systemInstruction,
      timeoutMs: args.timeoutMs ?? timeoutForTask(task, mode),
    });
  } catch (error) {
    const code = toErrorCode(error);
    const detail = code === "timeout" ? extractTimeoutDetail(error) : undefined;
    await record("failed", code, "UNKNOWN", false);
    return err(appFailure(code, false, detail));
  }

  // 5) Observe the SDK-reported source. Never trust the requested mode or caps.
  const source = outcome.observedSource;
  await emit("source-observed", { source, mode });
  if (source === "UNKNOWN"
    || (mode === "only_on_device" && source !== "ON_DEVICE")
    || (mode === "only_in_cloud" && source !== "IN_CLOUD")) {
    await record("untrusted", "unverified_source", source, false);
    return err(appFailure("unverified_source"));
  }

  const fallback = isFallback(mode, source);
  if (fallback) await emit("cloud-fallback", { requestedMode: mode, observedSource: source });
  await emit("result-delivered", { source, outputChars: outcome.text.length });
  await record("succeeded", undefined, source, fallback, outcome.text.length);
  return ok({
    text: outcome.text,
    observedSource: source,
    latencyMs: outcome.latencyMs,
    requestId,
    fallback,
    warnings: fallback
      ? [`Requested ${mode} but the SDK reported ${source}. The fallback was recorded and is visible in the Inspector.`]
      : [],
  });
}
