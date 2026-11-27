// src/lib/sync/syncValidator.ts
// Allowlist-based privacy validation. A manually supplied `sanitized: true` flag
// is never trusted; only an exact, known-safe shape can be synchronized.

import type { Run, AuditEvent } from "@/src/domain/types";
import { assertMetaSafe } from "@/src/domain/audit";

export interface SyncedRun {
  id: string;
  policy: Run["policy"];
  observedMode: Run["observedMode"];
  status: Run["status"];
  durationMs?: number;
  latencyMs?: number;
  createdAt: number;
  task?: Run["task"];
  model?: string;
  documentId?: string;
  requestedMode?: Run["requestedMode"];
  observedSource?: Run["observedSource"];
  payloadHash?: string;
  inputChars?: number;
  outputChars?: number;
  errorCode?: string;
}

export interface SyncedAuditEvent {
  id: string;
  kind: string;
  at: number;
  docRef?: string;
  runRef?: string;
  meta: Record<string, string | number | boolean | null>;
}

const RUN_KEYS = new Set([
  "id", "policy", "observedMode", "status", "durationMs", "latencyMs", "createdAt",
  "task", "model", "documentId", "requestedMode", "observedSource", "payloadHash",
  "inputChars", "outputChars", "errorCode",
]);

const AUDIT_KEYS = new Set(["id", "kind", "at", "docRef", "runRef", "meta"]);

const FORBIDDEN_KEYS = new Set([
  "text", "document", "title", "original", "map", "placeholder", "payload", "prompt",
  "response", "nonce", "token", "secret", "password", "apiKey", "raw",
]);

export function toSyncedRun(run: Run): SyncedRun {
  const synced: SyncedRun = {
    id: run.id,
    policy: run.policy,
    observedMode: run.observedMode,
    status: run.status,
    durationMs: run.durationMs,
    latencyMs: run.latencyMs,
    createdAt: run.createdAt,
    task: run.task,
    model: run.model ?? run.modelConfig,
    documentId: run.documentId,
    requestedMode: run.requestedMode,
    observedSource: run.observedSource,
    payloadHash: run.payloadHash,
    inputChars: run.inputChars,
    outputChars: run.outputChars,
    errorCode: run.errorCode,
  };
  // payloadHash is a hex digest, never raw content, but still length-checked.
  if (synced.payloadHash) assertMetaSafe({ payloadHash: synced.payloadHash });
  return synced;
}

export function toSyncedAuditEvent(event: AuditEvent): SyncedAuditEvent {
  const synced: SyncedAuditEvent = {
    id: event.id,
    kind: event.type,
    at: event.at,
    docRef: event.documentId,
    runRef: event.runId,
    meta: { ...(event.meta ?? {}) },
  };
  assertMetaSafe(synced.meta);
  return synced;
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: Set<string>): boolean {
  return Object.keys(value).every((key) => allowed.has(key));
}

function hasForbiddenKey(value: Record<string, unknown>): boolean {
  return Object.keys(value).some((key) => FORBIDDEN_KEYS.has(key));
}

export function validateSyncPayload(entityType: string, payload: unknown): payload is Record<string, unknown> {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const value = payload as Record<string, unknown>;

  if (hasForbiddenKey(value)) return false;

  if (entityType === "run") {
    if (!hasOnlyKeys(value, RUN_KEYS)) return false;
    if (typeof value.id !== "string" || value.id.length < 1) return false;
    if (typeof value.policy !== "string") return false;
    if (typeof value.observedMode !== "string") return false;
    if (typeof value.status !== "string") return false;
    if (typeof value.createdAt !== "number" || !Number.isFinite(value.createdAt)) return false;
    for (const key of ["durationMs", "latencyMs", "inputChars", "outputChars"]) {
      if (value[key] !== undefined && (typeof value[key] !== "number" || !Number.isFinite(value[key] as number))) return false;
    }
    if (value.payloadHash !== undefined && typeof value.payloadHash !== "string") return false;
    if (value.errorCode !== undefined && typeof value.errorCode !== "string") return false;
    return true;
  }

  if (entityType === "audit_event") {
    if (!hasOnlyKeys(value, AUDIT_KEYS)) return false;
    if (typeof value.id !== "string" || value.id.length < 1) return false;
    if (typeof value.kind !== "string") return false;
    if (typeof value.at !== "number" || !Number.isFinite(value.at)) return false;
    if (value.docRef !== undefined && typeof value.docRef !== "string") return false;
    if (value.runRef !== undefined && typeof value.runRef !== "string") return false;
    if (!value.meta || typeof value.meta !== "object" || Array.isArray(value.meta)) return false;
    try {
      assertMetaSafe(value.meta as Record<string, string | number | boolean | null>);
    } catch {
      return false;
    }
    return true;
  }

  return false;
}
