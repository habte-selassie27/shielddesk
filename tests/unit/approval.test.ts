import { describe, it, expect } from "vitest";
import { buildPayload, hashPayload } from "@/src/domain/payload";
import { createApproval, authorizeApproval } from "@/src/domain/approval";

describe("approval gate", () => {
  it("hash changes when payload changes", async () => {
    const p1 = buildPayload("summarize", "doc A", undefined, "m");
    const p2 = buildPayload("summarize", "doc B", undefined, "m");
    const h1 = await hashPayload(p1);
    const h2 = await hashPayload(p2);
    expect(h1).not.toBe(h2);
  });

  it("expiry invalidates", async () => {
    const p = buildPayload("summarize", "doc", undefined, "m");
    const a = await createApproval(p, 1);
    const now = a.expiresAt + 1;
    const res = await authorizeApproval(p, a, 1, now);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("expired");
  });

  it("revision mismatch blocks", async () => {
    const p = buildPayload("summarize", "doc", undefined, "m");
    const a = await createApproval(p, 1);
    const res = await authorizeApproval(p, a, 2);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("revision-mismatch");
  });

  it("payload hash mismatch blocks", async () => {
    const p = buildPayload("summarize", "doc", undefined, "m");
    const a = await createApproval(p, 1);
    const p2 = buildPayload("summarize", "doc changed", undefined, "m");
    const res = await authorizeApproval(p2, a, 1);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("payload-hash-mismatch");
  });

  it("valid approval passes", async () => {
    const p = buildPayload("summarize", "doc", undefined, "m");
    const a = await createApproval(p, 1);
    const res = await authorizeApproval(p, a, 1);
    expect(res.ok).toBe(true);
  });

  it("single-run consumption: null approval blocks", async () => {
    const p = buildPayload("summarize", "doc", undefined, "m");
    const res = await authorizeApproval(p, null, 1);
    expect(res.ok).toBe(false);
  });
});
