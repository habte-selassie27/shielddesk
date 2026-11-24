import { describe, it, expect } from "vitest";
import { buildPayload, hashPayload } from "@/src/domain/payload";
import {
  createApproval,
  verifyApproval,
  markApprovalUsed,
  revokeApproval,
  approvalSecondsRemaining,
} from "@/src/domain/approval";

const payload = buildPayload("summarize", "Sanitized [EMAIL_1] text", undefined, "m");

describe("approval binding (INV-10..14)", () => {
  it("binds hash, revision, expiry and creates a nonce", async () => {
    const approval = await createApproval(payload, 3, "doc-1", 1_000, 600_000);
    expect(approval.id).toMatch(/^appr_/);
    expect(approval.nonce).toMatch(/^nonce_/);
    expect(approval.revision).toBe(3);
    expect(approval.expiresAt).toBe(601_000);
    expect(approval.payloadHash).toBe(await hashPayload(payload));
    expect(approvalSecondsRemaining(approval, 1_000)).toBe(600);
  });

  it("binds the exact prompt text, including task instructions", async () => {
    const otherTask = buildPayload("risks", "Sanitized [EMAIL_1] text", undefined, "m");
    expect(await hashPayload(payload)).not.toBe(await hashPayload(otherTask));
  });

  it("any one-character mutation fails with hash_mismatch", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    for (const changed of ["Sanitized [EMAIL_1] text!", " Sanitized [EMAIL_1] text", "sanitized [EMAIL_1] text"]) {
      const result = await verifyApproval(buildPayload("summarize", changed, undefined, "m"), approval, 1, { now: 1_000 });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("hash-mismatch");
    }
  });

  it("revision bump, expiry, use and revocation each invalidate", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    expect((await verifyApproval(payload, approval, 2, { now: 1_000 })).reason).toBe("revision-mismatch");
    expect((await verifyApproval(payload, approval, 1, { now: 11_001 })).reason).toBe("expired");
    expect((await verifyApproval(payload, markApprovalUsed(approval, 2_000), 1, { now: 1_000 })).reason).toBe("used");
    expect((await verifyApproval(payload, revokeApproval(approval, 2_000), 1, { now: 1_000 })).reason).toBe("revoked");
  });

  it("document mismatch blocks a payload approved for another document", async () => {
    const approval = await createApproval(payload, 1, "doc-a", 1_000, 10_000);
    const result = await verifyApproval(payload, approval, 1, { now: 1_000, documentId: "doc-b" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("document-mismatch");
  });
});
