// src/features/requestPipeline.ts
// Shared, strongly typed privacy-aware hybrid AI request model.
// The Workspace, Privacy Firewall and Inspector all read/write this shape.

import type { AuditEvent, Run } from "@/src/domain/types";
import { decidePolicy, allowedModes, policyLabel, POLICIES, type PrivacyPolicy } from "@/src/domain/policy";

// Re-exported so existing feature/page imports keep working while the policy
// decision itself lives in the domain layer (shared with the inference gateway).
export { decidePolicy, allowedModes, policyLabel, POLICIES, type PrivacyPolicy };
export type { PrivacyDecision } from "@/src/domain/policy";

export type RequestStage =
  | "created" | "scanned" | "sanitized" | "policy" | "approved" | "invoked" | "observed" | "returned" | "blocked";

export interface AIRequest {
  id: string;
  documentId?: string;
  task: string;
  policy: PrivacyPolicy;
  createdAt: number;
  status: "preparing" | "approved" | "completed" | "blocked";
}

export interface TraceStep {
  stage: RequestStage;
  at: number;
  label: string;
  detail: string;
}

/** Derive a human-readable execution trail from persisted run + audit metadata. */
export function buildTrace(run: Run, events: AuditEvent[]): TraceStep[] {
  const at = run.createdAt;
  const endAt = at + (run.latencyMs ?? run.durationMs ?? 0);
  const steps: TraceStep[] = [{
    stage: "created", at, label: "Request created",
    detail: `${run.task ?? "AI task"} requested${run.requestId ? ` (${run.requestId})` : ""}.`,
  }];

  // Primary correlation is the shared request id; run/document ids are the
  // backwards-compatible fallback for records written before it existed.
  const related = events.filter((e) =>
    (run.requestId !== undefined && e.meta?.requestId === run.requestId)
    || e.runId === run.id
    || (run.requestId === undefined && e.documentId !== undefined && e.documentId === run.documentId),
  );
  const stageFor = (type: AuditEvent["type"]): RequestStage => {
    switch (type) {
      case "request-created": return "created";
      case "scan":
      case "scan-completed": return "scanned";
      case "payload-built":
      case "sanitized": return "sanitized";
      case "policy":
      case "policy-decision": return "policy";
      case "approval-created":
      case "approval-recorded": return "approved";
      case "inference-started": return "invoked";
      case "source-observed":
      case "cloud-fallback": return "observed";
      case "result-delivered": return "returned";
      case "blocked-transmission": return "blocked";
      default: return "scanned";
    }
  };
  for (const event of related.sort((a, b) => a.at - b.at).slice(-10)) {
    steps.push({ stage: stageFor(event.type), at: event.at, label: event.type, detail: event.message });
  }

  // Stages that were not written as separate events are reconstructed from the
  // run's own metadata — never invented or read from model output.
  if (!steps.some((s) => s.stage === "sanitized") && (run.redactionCount ?? 0) > 0) {
    steps.push({
      stage: "sanitized", at, label: "Sanitized payload built",
      detail: `${run.redactionCount} value(s) redacted locally; the placeholder map stayed on this device.`,
    });
  }
  if (!steps.some((s) => s.stage === "policy") && (run.privacyPolicy || run.requestedMode)) {
    steps.push({
      stage: "policy", at, label: "Privacy policy decided",
      detail: `Policy: ${run.privacyPolicy ?? run.policy}. Requested mode: ${run.requestedMode ?? "unknown"}.`,
    });
  }
  if (!steps.some((s) => s.stage === "approved") && run.approved) {
    steps.push({
      stage: "approved", at, label: "User approved sanitized payload",
      detail: "Approval bound to this payload hash, revision and expiry.",
    });
  }

  steps.push({
    stage: "invoked", at: endAt,
    label: "Firebase AI Logic invoked",
    detail: `Requested ${run.requestedMode ?? "mode"}. Model: ${run.model ?? run.modelConfig ?? "SDK default"}.`,
  });
  steps.push({
    stage: "observed", at: endAt,
    label: "Inference source observed",
    detail: `${run.observedSource ?? "UNKNOWN"} — read from the SDK response, never inferred from latency.`,
  });
  if (run.fallback) {
    steps.push({
      stage: "observed", at: endAt, label: "Execution fallback observed",
      detail: `SDK reported ${run.observedSource} although ${run.requestedMode} was requested.`,
    });
  }
  steps.push({
    stage: run.status === "blocked" ? "blocked" : "returned",
    at: endAt,
    label: run.status === "blocked" ? "Transmission blocked" : "Result returned",
    detail: run.status === "blocked"
      ? `Firewall blocked the request (${run.errorCode ?? "policy"}). No inference ran.`
      : `Run ${run.status}. ${run.outputChars ?? 0} output characters.`,
  });
  return steps.sort((a, b) => a.at - b.at);
}
