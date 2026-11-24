// src/domain/audit.ts
// Metadata-only audit hygiene guard (Part 9.9). No raw document text may ever
// appear in audit metadata, logs or telemetry.

import type { AuditEvent } from "@/src/domain/types";

export const MAX_META_STRING = 64;

export function assertMetaSafe(meta: AuditEvent["meta"]): void {
  if (!meta) return;
  for (const [key, value] of Object.entries(meta)) {
    if (key.length > MAX_META_STRING) {
      throw new Error(`audit meta key '${key.slice(0, 16)}…' too long: possible raw text leak`);
    }
    if (typeof value === "string" && value.length > MAX_META_STRING) {
      throw new Error(`audit meta '${key.slice(0, 16)}…' too long: possible raw text leak`);
    }
  }
}

export function safeMeta(meta: AuditEvent["meta"]): AuditEvent["meta"] {
  assertMetaSafe(meta);
  return meta;
}
