// src/features/inferenceOrchestrator.ts
// ONE shared pipeline for every AI-enabled page: request id → firewall preflight →
// approved execution through Firebase AI Logic → context propagated to Inspector/Audit.
// This module never implements its own inference; it delegates to inference/gateway.

import { newId } from "@/src/domain/ids";
import { scanText } from "@/src/privacy/scanner";
import { decidePolicy, allowedModes, type PrivacyPolicy } from "@/src/features/requestPipeline";
import { runCloudAnalysis, type CloudRunArgs, type CloudResult } from "@/src/inference/gateway";
import type { Result } from "@/src/domain/result";

export function createRequestId(): string {
  return newId("req");
}

export interface PreflightResult {
  requestId: string;
  findings: ReturnType<typeof scanText>;
  high: number;
  allowed: boolean;
  reason: string;
}

/** Shared firewall check used by Workspace, Privacy Firewall and Playground. */
export function firewallPreflight(args: {
  text: string;
  policy: PrivacyPolicy;
  declaredNonSensitive?: boolean;
}): PreflightResult {
  const requestId = createRequestId();
  const findings = scanText(args.text);
  const high = findings.filter((f) => f.severity === "high" || f.severity === "critical").length;
  const decision = decidePolicy({
    policy: args.policy,
    originalPresent: args.text.length > 0,
    sanitized: false,
    approved: false,
  });
  if (args.text.trim().length === 0) {
    return { requestId, findings, high, allowed: false, reason: "No text to process." };
  }
  if (high > 0 && !args.declaredNonSensitive) {
    return { requestId, findings, high, allowed: false, reason: `${high} high/critical finding(s) detected. Review and sanitize first.` };
  }
  if (args.policy === "strict_local" && allowedModes(args.policy).length === 0) {
    return { requestId, findings, high, allowed: false, reason: "No permitted inference mode for this policy." };
  }
  return {
    requestId,
    findings,
    high,
    allowed: true,
    reason: decision.requiresApproval
      ? "Sanitized payload requires explicit approval before cloud transmission."
      : decision.reason,
  };
}

export type ApprovedRunArgs = Omit<CloudRunArgs, "deps"> & {
  deps: CloudRunArgs["deps"];
  requestId: string;
  policy: PrivacyPolicy;
  findingsCount: number;
  redactionCount: number;
  approved: boolean;
};

/** Execute an approved payload with the shared request context attached. */
export async function runApprovedInference(args: ApprovedRunArgs): Promise<Result<CloudResult>> {
  const { requestId, policy, findingsCount, redactionCount, approved, ...rest } = args;
  return runCloudAnalysis({
    ...rest,
    deps: {
      ...rest.deps,
      requestContext: { requestId, policy, findingsCount, redactionCount, approved },
    },
  });
}
