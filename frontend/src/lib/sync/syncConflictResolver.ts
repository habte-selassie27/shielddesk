// src/lib/sync/syncConflictResolver.ts
// Turns a delivery result into a queue action. Duplicate delivery is treated as
// success (idempotency), not as a failure.

import type { SyncDeliveryResult } from "./types";

export type QueueAction = "synced" | "retry" | "dead_letter";

export interface ResolvedDelivery {
  action: QueueAction;
  reason: string;
  delayMs?: number;
}

export function resolveDelivery(result: SyncDeliveryResult, retryCount: number): ResolvedDelivery {
  if (result.ok || result.duplicate) {
    return { action: "synced", reason: result.duplicate ? "duplicate" : "delivered" };
  }

  if (result.retryable) {
    return { action: "retry", reason: result.code ?? "retryable", delayMs: undefined };
  }

  // Permanent validation/permission/conflict errors are not retried forever.
  return { action: "dead_letter", reason: result.code ?? "permanent_failure" };
}

export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}
