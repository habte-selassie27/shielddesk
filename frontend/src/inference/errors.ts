// src/inference/errors.ts
// Stable error taxonomy. Raw SDK messages are NEVER shown to users because they can echo
// document content (INV-03).

export type ErrorCode =
  | "local_model_not_available"
  | "local_model_downloading"
  | "app_check_failed"
  | "approval_expired"
  | "approval_used"
  | "approval_revoked"
  | "approval_revision_mismatch"
  | "approval_hash_mismatch"
  | "cloud_requires_approved_payload"
  | "prefer_modes_can_leave_device"
  | "unverified_source"
  | "quota"
  | "timeout"
  | "offline"
  | "not_configured"
  | "cloud_killed"
  | "payload_too_large"
  | "unknown";

export const ErrorCodes: Record<ErrorCode, string> = {
  local_model_not_available: "The on-device model is not available on this device/browser. Local-only runs are blocked, not sent to the cloud.",
  local_model_downloading: "The on-device model is still downloading. Try again when it is ready.",
  app_check_failed: "App Check verification failed. Cloud calls are disabled.",
  approval_expired: "Approval expired. Review and approve the payload again.",
  approval_used: "This approval was already used. Approve again to retry.",
  approval_revoked: "The approval was revoked after an edit.",
  approval_revision_mismatch: "The document changed after approval. The run was blocked.",
  approval_hash_mismatch: "The payload changed after approval. The run was blocked.",
  cloud_requires_approved_payload: "Cloud runs need an approved sanitized payload.",
  prefer_modes_can_leave_device: "This mode may send data to the cloud. Use sanitized or non-sensitive text.",
  unverified_source: "Could not verify where inference ran. The output was discarded.",
  quota: "Rate or quota limit reached. Try again later.",
  timeout: "The request timed out. Nothing was changed. Approve again to retry.",
  offline: "You appear to be offline. Cloud features are paused; local features still work.",
  not_configured: "Firebase is not configured. Set the VITE_FIREBASE_* variables in .env.local.",
  cloud_killed: "Cloud inference is paused by the emergency kill switch. Only on-device features are available.",
  payload_too_large: "The payload is too large for one cloud request. Shorten the document; chunking is not available yet.",
  unknown: "Something went wrong. No raw document text was sent.",
};

export interface AppFailure {
  code: ErrorCode;
  message: string;
  recoverable: boolean;
}

export function appFailure(code: ErrorCode, recoverable = false): AppFailure {
  return { code, message: ErrorCodes[code], recoverable };
}

/** Map an unknown thrown value to a taxonomy code without reading user content. */
export function toErrorCode(error: unknown): ErrorCode {
  if (!error || typeof error !== "object") return "unknown";
  const e = error as { name?: string; code?: string | number; message?: string };
  // Inspect keywords only to classify; never include the message in user-facing copy.
  const haystack = `${e.name ?? ""} ${e.code ?? ""} ${e.message ?? ""}`.toLowerCase();
  if (haystack.includes("cloud_killed") || haystack.includes("kill switch")) return "cloud_killed";
  if (haystack.includes("quota") || haystack.includes("429") || haystack.includes("resource_exhausted")) return "quota";
  if (haystack.includes("timeout") || haystack.includes("deadline") || haystack.includes("abort")) return "timeout";
  if (haystack.includes("app-check") || haystack.includes("appcheck") || haystack.includes("401")) return "app_check_failed";
  if (haystack.includes("offline") || haystack.includes("network") || haystack.includes("fetch")) return "offline";
  if (haystack.includes("not-configured") || haystack.includes("not configured")) return "not_configured";
  if (haystack.includes("local") && haystack.includes("unavailable")) return "local_model_not_available";
  return "unknown";
}

export function failureMessage(error: unknown): string {
  return ErrorCodes[toErrorCode(error)];
}
