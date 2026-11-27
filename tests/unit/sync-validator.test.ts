import { describe, it, expect } from "vitest";
import {
  validateSyncPayload,
  toSyncedRun,
  toSyncedAuditEvent,
} from "@/src/lib/sync/syncValidator";
import type { Run, AuditEvent } from "@/src/domain/types";

describe("sync allowlist validator", () => {
  it("accepts an exact run payload", () => {
    const run = { id: "r1", policy: "approved-hybrid", observedMode: "cloud", status: "succeeded", createdAt: 1, inputChars: 10 } as Run;
    const payload = toSyncedRun(run);
    expect(validateSyncPayload("run", payload)).toBe(true);
  });

  it("rejects unknown or forbidden run fields", () => {
    expect(validateSyncPayload("run", { id: "r", policy: "x", observedMode: "cloud", status: "succeeded", createdAt: 1, text: "secret" })).toBe(false);
    expect(validateSyncPayload("run", { id: "r", policy: "x", observedMode: "cloud", status: "succeeded", createdAt: 1, foo: 1 })).toBe(false);
  });

  it("accepts an exact audit payload", () => {
    const event = { id: "a1", type: "scan", severity: "info", message: "x", at: 1, meta: { findings: 1 } } as AuditEvent;
    const payload = toSyncedAuditEvent(event);
    expect(validateSyncPayload("audit_event", payload)).toBe(true);
  });

  it("rejects audit payloads with long metadata or unknown keys", () => {
    const event = { id: "a1", type: "scan", severity: "info", message: "x", at: 1, meta: { note: "x".repeat(65) } } as AuditEvent;
    expect(() => toSyncedAuditEvent(event)).toThrow();
    expect(validateSyncPayload("audit_event", { id: "a", kind: "scan", at: 1, meta: {}, extra: 1 })).toBe(false);
  });

  it("rejects non-allowlisted entity types", () => {
    expect(validateSyncPayload("document", { id: "d" })).toBe(false);
  });
});
