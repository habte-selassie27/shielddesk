// src/features/requestPipeline.ts
// Shared, strongly typed privacy-aware hybrid AI request model.
// The Workspace, Privacy Firewall and Inspector all read/write this shape.

import type { AuditEvent, InferenceModeId, Run } from "@/src/domain/types";

export type PrivacyPolicy = "strict_local" | "sanitized_hybrid" | "manual_approval";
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

export interface PrivacyDecision {
  allow: boolean;
  reason: string;
  requiresApproval: boolean;
  policy: PrivacyPolicy;
}

export interface TraceStep {
  stage: RequestStage;
  at: number;
  label: string;
  detail: string;
}

export const POLICIES: Array<{ id: PrivacyPolicy; label: string; description: string }> = [
  { id: "strict_local", label: "Strict Local", description: "On-device only. No cloud fallback. Blocked if the model is unavailable." },
  { id: "sanitized_hybrid", label: "Sanitized Hybrid", description: "Scan, redact, then allow the approved sanitized prompt to use hybrid modes." },
  { id: "manual_approval", label: "Manual Approval", description: "Prepare the sanitized request and require explicit approval before transmission." },
];

export function policyLabel(policy: PrivacyPolicy): string {
  return POLICIES.find((p) => p.id === policy)?.label ?? policy;
}

/** Privacy policy decides WHAT may leave; the SDK decides WHERE inference runs. */
export function decidePolicy(args: {
  policy: PrivacyPolicy;
  originalPresent: boolean;
  sanitized: boolean;
  approved: boolean;
}): PrivacyDecision {
  const { policy } = args;
  if (args.originalPresent && !args.sanitized) {
    return { allow: false, reason: "Original confidential content cannot be transmitted.", requiresApproval: false, policy };
  }
  if (policy === "strict_local") {
    return { allow: true, reason: "Local-only execution permitted; no cloud fallback allowed.", requiresApproval: false, policy };
  }
  if (policy === "manual_approval") {
    return args.approved
      ? { allow: true, reason: "Explicit approval recorded for this exact payload.", requiresApproval: false, policy }
      : { allow: false, reason: "Manual approval is required before transmission.", requiresApproval: true, policy };
  }
  return args.sanitized
    ? { allow: true, reason: "Approved sanitized payload permitted for hybrid inference.", requiresApproval: false, policy }
    : { allow: false, reason: "Sanitization required before hybrid inference.", requiresApproval: true, policy };
}

/** Policy gates the mode set. ONLY_ON_DEVICE never leaves the device. */
export function allowedModes(policy: PrivacyPolicy): InferenceModeId[] {
  if (policy === "strict_local") return ["only_on_device"];
  if (policy === "manual_approval") return ["only_in_cloud"];
  return ["only_on_device", "prefer_on_device", "prefer_in_cloud", "only_in_cloud"];
}

/** Derive a human-readable execution trail from persisted run + audit metadata. */
export function buildTrace(run: Run, events: AuditEvent[]): TraceStep[] {
  const at = run.createdAt;
  const steps: TraceStep[] = [{
    stage: "created", at, label: "Request created",
    detail: `${run.task ?? "AI task"} requested in Workspace.`,
  }];
  const related = events.filter((e) => e.runId === run.id || e.documentId === run.documentId);
  for (const event of related.slice(-8)) {
    steps.push({
      stage: "scanned", at: event.at, label: event.type,
      detail: event.message,
    });
  }
  steps.push({
    stage: "invoked", at: at + (run.latencyMs ?? run.durationMs ?? 0),
    label: "Firebase AI Logic invoked",
    detail: `Requested ${run.requestedMode ?? "mode"}. Model: ${run.model ?? run.modelConfig ?? "SDK default"}.`,
  });
  steps.push({
    stage: "observed", at: at + (run.latencyMs ?? run.durationMs ?? 0),
    label: "Inference source observed",
    detail: `${run.observedSource ?? "UNKNOWN"} — read from the SDK response, never inferred from latency.`,
  });
  steps.push({
    stage: run.status === "blocked" ? "blocked" : "returned",
    at: at + (run.latencyMs ?? run.durationMs ?? 0),
    label: run.status === "blocked" ? "Transmission blocked" : "Result returned",
    detail: run.status === "blocked"
      ? `Firewall blocked the request (${run.errorCode ?? "policy"}). No inference ran.`
      : `Run ${run.status}. ${run.outputChars ?? 0} output characters.`,
  });
  return steps.sort((a, b) => a.at - b.at);
}
