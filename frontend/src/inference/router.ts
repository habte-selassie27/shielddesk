// src/inference/router.ts
// Routing POLICY only. Execution is performed by the Firebase AI Logic SDK (Part 10.1).
// This module is pure and fail-closed: if a mode cannot be verified as safe, it blocks.

import type { CapabilityStatus, InferenceModeId, Sensitivity } from "@/src/domain/types";

export interface ModePolicy {
  allowed: boolean;
  reason?: string;
}

export function isModeAllowed(mode: InferenceModeId, sensitivity: Sensitivity): ModePolicy {
  switch (mode) {
    case "only_on_device":
      // Raw text is allowed here. This is the ONLY mode permitted to see raw text.
      return { allowed: true };
    case "only_in_cloud":
      // `non_sensitive` is a user declaration PLUS a clean deterministic scan, and
      // it carries exactly the same cloud exposure as `prefer_in_cloud` — which is
      // already allowed here. Gating only_in_cloud on `sanitized_approved` alone
      // made this branch unreachable and left the Playground unable to run the
      // mode at all. Raw text still requires an approved sanitized payload.
      return sensitivity === "sanitized_approved" || sensitivity === "non_sensitive"
        ? { allowed: true }
        : { allowed: false, reason: "cloud_requires_approved_payload" };
    case "prefer_on_device":
    case "prefer_in_cloud":
      return sensitivity === "raw_sensitive"
        ? { allowed: false, reason: "prefer_modes_can_leave_device" }
        : { allowed: true };
    default:
      return { allowed: false, reason: "unknown_inference_mode" };
  }
}

export interface RouteRequest {
  mode: InferenceModeId;
  sensitivity: Sensitivity;
  caps: CapabilityStatus;
  /** Present when sensitivity === 'sanitized_approved'. */
  approval?: { usedAt?: number; revokedAt?: number; expiresAt: number };
  now?: number;
  /** Injected from config. When true, every mode that can reach the cloud is blocked. */
  killCloudRuns?: boolean;
}

export type RouteDecision =
  | { go: true; mode: InferenceModeId }
  | { go: false; reason: string };

export function decide(request: RouteRequest): RouteDecision {
  const policy = isModeAllowed(request.mode, request.sensitivity);
  if (!policy.allowed) return { go: false, reason: policy.reason ?? "mode_not_allowed" };

  // INV-21: the emergency brake blocks ALL cloud-capable modes, including prefer_*.
  const canLeaveDevice = request.mode !== "only_on_device";
  if (request.killCloudRuns && canLeaveDevice) return { go: false, reason: "cloud_killed" };

  if (request.mode === "only_on_device") {
    if (request.caps.status === "unavailable") return { go: false, reason: "local_model_not_available" };
    if (request.caps.status === "downloading") return { go: false, reason: "local_model_downloading" };
    if (request.caps.status !== "supported") return { go: false, reason: "local_model_not_available" };
  }

  if (request.mode === "only_in_cloud") {
    if (request.caps.appCheck !== "token_ok") return { go: false, reason: "app_check_failed" };
    // A user-declared non-sensitive document is its own authorization for the
    // Playground/Lab path. Every other cloud run requires a real approval.
    if (request.sensitivity === "non_sensitive") return { go: true, mode: request.mode };
    if (!request.approval) return { go: false, reason: "cloud_requires_approved_payload" };
    const now = request.now ?? Date.now();
    if (request.approval.revokedAt !== undefined) return { go: false, reason: "approval_revoked" };
    if (request.approval.usedAt !== undefined) return { go: false, reason: "approval_used" };
    if (now > request.approval.expiresAt) return { go: false, reason: "approval_expired" };
  }

  return { go: true, mode: request.mode };
}
