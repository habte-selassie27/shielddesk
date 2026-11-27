// src/lib/sync/types.ts
// Synchronization contracts. Cloud sync is OFF by default and every payload is
// allowlisted metadata. Raw document text, extracted values, placeholder maps,
// tokens, nonces and raw prompts can never be synchronized.

export type SyncDestination = "firestore" | "postgres";
export type SyncStatus = "pending" | "inflight" | "synced" | "failed" | "dead_letter";

export interface SyncProgress {
  total: number;
  processed: number;
  succeeded: number;
  failed: number;
  deadLettered: number;
  skipped: number;
}

export interface SyncReport {
  startedAt: number;
  finishedAt: number;
  enabled: boolean;
  offline: boolean;
  progress: SyncProgress;
  errors: Array<{ id: string; destination: SyncDestination; code: string; message: string }>;
}

export interface SyncDeliveryResult {
  ok: boolean;
  /** True when the remote already has this exact record (idempotent). */
  duplicate?: boolean;
  /** HTTP-ish / SDK error code; undefined on success. */
  code?: string;
  message?: string;
  /** True for network/timeout/5xx/429; false for permanent 4xx validation errors. */
  retryable?: boolean;
}

export interface SyncConflict {
  kind: "duplicate" | "version" | "validation" | "permission" | "network";
  resolution: "skip" | "retry" | "dead_letter";
  reason: string;
}

export interface SyncEngineOptions {
  /** Override destinations for tests. */
  destinations?: SyncDestination[];
  /** Override network state for tests. */
  online?: boolean;
  /** Progress callback. */
  onProgress?: (progress: SyncProgress) => void;
  /** Maximum delivery attempts before dead-lettering. */
  maxAttempts?: number;
}

export const SYNC_SETTINGS_KEY = "cloudSyncEnabled" as const;
export const SYNC_DESTINATIONS_KEY = "syncDestinations" as const;
export const MAX_SYNC_ATTEMPTS = 5;
export const BASE_BACKOFF_MS = 1_000;
export const MAX_BACKOFF_MS = 30_000;
