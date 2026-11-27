// src/lib/sync/syncRetry.ts
// Bounded exponential backoff with jitter. Used for retryable delivery failures.

import { BASE_BACKOFF_MS, MAX_BACKOFF_MS, MAX_SYNC_ATTEMPTS } from "./types";

export function computeBackoffMs(retryCount: number, random = Math.random()): number {
  const exponent = Math.max(0, retryCount);
  const raw = BASE_BACKOFF_MS * 2 ** exponent;
  const capped = Math.min(raw, MAX_BACKOFF_MS);
  // Full jitter avoids synchronized retry storms.
  return Math.floor(capped * random);
}

export function shouldRetry(retryCount: number, maxAttempts = MAX_SYNC_ATTEMPTS): boolean {
  return retryCount < maxAttempts;
}
