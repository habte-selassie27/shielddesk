import { describe, it, expect, vi } from "vitest";
import { firewallPreflight, runApprovedInference, createRequestId } from "@/src/features/inferenceOrchestrator";
import { buildPayload } from "@/src/domain/payload";
import { createApproval } from "@/src/domain/approval";
import { fixedClock } from "@/src/domain/clock";

const payload = buildPayload("summarize", "Approved [EMAIL_1] payload", undefined, "test-model");

describe("shared inference orchestrator", () => {
  it("creates a request id and blocks risky text unless declared non-sensitive", () => {
    const id = createRequestId();
    expect(id).toMatch(/^req_/);
    const sensitive = "Contact john@example.com and IBAN DE89 3704 0044 0532 0130 00";
    const blocked = firewallPreflight({ text: sensitive, policy: "sanitized_hybrid" });
    expect(blocked.allowed).toBe(false);
    expect(blocked.high).toBeGreaterThan(0);
    const allowed = firewallPreflight({ text: sensitive, policy: "sanitized_hybrid", declaredNonSensitive: true });
    expect(allowed.allowed).toBe(true);
  });

  it("propagates request context into the cloud result", async () => {
    const approval = await createApproval(payload, 1, "doc_12345678", 1_000, 10_000);
    const result = await runApprovedInference({
      approval,
      payload,
      currentRevision: 1,
      task: "summarize",
      requestId: "req_test1234",
      policy: "sanitized_hybrid",
      findingsCount: 3,
      redactionCount: 1,
      approved: true,
      deps: {
        caps: { status: "supported", appCheck: "token_ok" },
        clock: fixedClock(1_000),
        runs: { append: vi.fn(async () => undefined) },
        audit: { append: vi.fn(async () => undefined) },
        approvals: { markUsed: vi.fn(async () => undefined) },
        executor: { execute: vi.fn(async () => ({ text: "ok", observedSource: "IN_CLOUD" as const, latencyMs: 12 })) },
      },
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.requestId).toBe("req_test1234");
  });
});
