import { describe, it, expect } from "vitest";
import {
  RunCreate, DocumentCreate, AuditCreate, ApprovalCreate, parseStrict,
} from "../../backend/src/validators";
import { rateLimit, resetRateLimit } from "../../backend/src/middleware/rateLimit";
import { config } from "../../backend/src/config";

const HASH = "a".repeat(64);
const ID = "doc_12345678";

const validRun = {
  id: "run_12345678",
  task: "cloud_analysis",
  requestedMode: "only_in_cloud",
  observedSource: "IN_CLOUD",
  model: "sdk-default",
  status: "succeeded",
  inputChars: 120,
};

describe("Tier B validators — no raw text reaches the backend (INV-04)", () => {
  it("accepts a valid metadata run", () => {
    expect(RunCreate.safeParse(validRun).success).toBe(true);
  });

  it("rejects unknown fields including raw text, title and mapping", () => {
    for (const key of ["text", "document", "title", "mapping", "original", "payload"]) {
      expect(RunCreate.safeParse({ ...validRun, [key]: "john.miller@acme.example" }).success).toBe(false);
    }
    expect(DocumentCreate.safeParse({ id: ID, titleHash: HASH, revision: 1, charsOriginal: 10, text: "secret" }).success).toBe(false);
  });

  it("rejects oversized free-text in audit meta", () => {
    const long = "x".repeat(65);
    expect(AuditCreate.safeParse({ id: ID, kind: "cloud-run", at: 1, meta: { note: long } }).success).toBe(false);
  });

  it("rejects malformed hashes and non-hex approval payload hashes", () => {
    expect(ApprovalCreate.safeParse({
      id: ID, documentId: ID, documentRevision: 1,
      payloadHash: "not-a-hash", createdAt: 1, expiresAt: 2,
    }).success).toBe(false);
  });

  it("parseStrict never returns the rejected value", () => {
    const result = parseStrict(RunCreate, { ...validRun, text: "LEAK_SENTINEL" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(JSON.stringify(result)).not.toContain("LEAK_SENTINEL");
  });

  it("enforces the configured rate limit", () => {
    resetRateLimit();
    const original = config.rateLimitPerMinute;
    (config as { rateLimitPerMinute: number }).rateLimitPerMinute = 2;
    const fakeRes = { status: () => ({ json: () => undefined }), setHeader: () => undefined } as never;
    const next = () => undefined;
    const req = { ip: "127.0.0.99" } as never;
    try {
      rateLimit(req, fakeRes, next);
      rateLimit(req, fakeRes, next);
      let blocked = false;
      rateLimit(req, { ...fakeRes, status: () => ({ json: () => { blocked = true; } }) } as never, next);
      expect(blocked).toBe(true);
    } finally {
      (config as { rateLimitPerMinute: number }).rateLimitPerMinute = original;
      resetRateLimit();
    }
  });
});
