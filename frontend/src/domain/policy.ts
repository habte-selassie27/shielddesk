// src/domain/policy.ts
// Privacy policy is a domain concern: it decides WHAT may leave the device.
// The Firebase AI Logic SDK decides WHERE inference actually runs.

import type { InferenceModeId } from "@/src/domain/types";

/**
 * POLICY A — Strict Local, B — Sanitize Before Cloud,
 * C — No Sensitive Cloud Data, D — User-Controlled.
 */
export type PolicyCode = "A" | "B" | "C" | "D";
export type PrivacyPolicy =
  | "strict_local"
  | "sanitized_hybrid"
  | "no_sensitive_cloud"
  | "manual_approval";

export const POLICY_CODES: Record<PolicyCode, PrivacyPolicy> = {
  A: "strict_local",
  B: "sanitized_hybrid",
  C: "no_sensitive_cloud",
  D: "manual_approval",
};

export interface PrivacyDecision {
  allow: boolean;
  reason: string;
  requiresApproval: boolean;
  policy: PrivacyPolicy;
}

export const POLICIES: Array<{ id: PrivacyPolicy; code: PolicyCode; label: string; description: string }> = [
  { id: "strict_local", code: "A", label: "Strict Local", description: "POLICY A — On-device only. No cloud fallback. Blocked if the model is unavailable." },
  { id: "sanitized_hybrid", code: "B", label: "Sanitized Hybrid", description: "POLICY B — Scan, redact, then allow the approved sanitized prompt to use hybrid modes." },
  { id: "no_sensitive_cloud", code: "C", label: "No Sensitive Cloud Data", description: "POLICY C — Cloud only with a sanitized payload that has no unresolved sensitive findings; local processing is always allowed." },
  { id: "manual_approval", code: "D", label: "User-Controlled", description: "POLICY D — You choose the mode; detected entities are shown and explicit approval is required before cloud transmission." },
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
  /** Outstanding findings after redaction; required by POLICY C. */
  findingsCount?: number;
}): PrivacyDecision {
  const { policy } = args;
  if (args.originalPresent && !args.sanitized) {
    return { allow: false, reason: "Original confidential content cannot be transmitted.", requiresApproval: false, policy };
  }
  if (policy === "strict_local") {
    return { allow: true, reason: "Local-only execution permitted; no cloud fallback allowed.", requiresApproval: false, policy };
  }
  if (policy === "no_sensitive_cloud") {
    const unresolved = args.findingsCount ?? 0;
    if (!args.sanitized || unresolved > 0) {
      return {
        allow: false,
        reason: "POLICY C blocks the cloud while sensitive findings remain unresolved.",
        requiresApproval: true,
        policy,
      };
    }
    return { allow: true, reason: "POLICY C: sanitized payload has no unresolved findings.", requiresApproval: false, policy };
  }
  if (policy === "manual_approval") {
    return args.approved
      ? { allow: true, reason: "POLICY D: explicit approval recorded for this exact payload.", requiresApproval: false, policy }
      : { allow: false, reason: "POLICY D: approval is required before transmission.", requiresApproval: true, policy };
  }
  return args.sanitized
    ? { allow: true, reason: "Approved sanitized payload permitted for hybrid inference.", requiresApproval: false, policy }
    : { allow: false, reason: "Sanitization required before hybrid inference.", requiresApproval: true, policy };
}

/** Policy gates the mode set. ONLY_ON_DEVICE never leaves the device. */
export function allowedModes(policy: PrivacyPolicy): InferenceModeId[] {
  if (policy === "strict_local") return ["only_on_device"];
  if (policy === "no_sensitive_cloud") return ["only_on_device", "only_in_cloud"];
  if (policy === "manual_approval") return ["only_in_cloud"];
  return ["only_on_device", "prefer_on_device", "prefer_in_cloud", "only_in_cloud"];
}
