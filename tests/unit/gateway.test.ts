import { describe, it, expect, vi } from "vitest";
import { buildPayload, composePrompt } from "@/src/domain/payload";
import { createApproval } from "@/src/domain/approval";
import { fixedClock } from "@/src/domain/clock";
import { runCloudAnalysis, type GatewayDeps } from "@/src/inference/gateway";
import type { Approval, CapabilityStatus, InferenceSource, Run } from "@/src/domain/types";

const payload = buildPayload("summarize", "Approved [EMAIL_1] payload", undefined, "test-model");
const clock = fixedClock(1_000);
const caps: CapabilityStatus = { status: "supported", appCheck: "token_ok" };

function deps(overrides: Partial<GatewayDeps> = {}): GatewayDeps & {
  runs: { append: ReturnType<typeof vi.fn> };
  audit: { append: ReturnType<typeof vi.fn> };
  approvals: { markUsed: ReturnType<typeof vi.fn> };
} {
  return {
    caps,
    clock,
    runs: { append: vi.fn(async () => undefined) },
    audit: { append: vi.fn(async () => undefined) },
    approvals: { markUsed: vi.fn(async () => undefined) },
    executor: { execute: vi.fn(async () => ({ text: "result", observedSource: "IN_CLOUD" as InferenceSource, latencyMs: 42 })) },
    ...overrides,
  } as GatewayDeps & {
    runs: { append: ReturnType<typeof vi.fn> };
    audit: { append: ReturnType<typeof vi.fn> };
    approvals: { markUsed: ReturnType<typeof vi.fn> };
  };
}

describe("cloud gateway (INV-01, 10-14, 20-23)", () => {
  it("runs once with an approved payload and records observed IN_CLOUD", async () => {
    const approval = await createApproval(payload, 1, "doc-1", 1_000, 10_000);
    const d = deps();
    const result = await runCloudAnalysis({ approval, payload, currentRevision: 1, task: "summarize", deps: d });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.observedSource).toBe("IN_CLOUD");
    expect(d.executor?.execute).toHaveBeenCalledWith(
      expect.objectContaining({ prompt: composePrompt(payload), mode: "only_in_cloud" }),
    );
    expect(d.approvals.markUsed).toHaveBeenCalledWith(approval.id, 1_000);
    expect(d.runs.append).toHaveBeenCalledTimes(1);
    expect(d.audit.append).toHaveBeenCalledTimes(1);
    const run = d.runs.append.mock.calls[0][0] as Run;
    expect(run.requestedMode).toBe("only_in_cloud");
    expect(run.observedSource).toBe("IN_CLOUD");
    expect(run.status).toBe("succeeded");
  });

  it("blocks a mutated payload and makes no SDK call", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    const mutated = buildPayload("summarize", "Approved [EMAIL_1] payload changed", undefined, "test-model");
    const d = deps();
    const result = await runCloudAnalysis({ approval, payload: mutated, currentRevision: 1, task: "summarize", deps: d });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("approval_hash_mismatch");
    expect(d.executor?.execute).not.toHaveBeenCalled();
    expect(d.runs.append).toHaveBeenCalledTimes(1);
    const run = d.runs.append.mock.calls[0][0] as Run;
    expect(run.status).toBe("blocked");
  });

  it("blocks when the server-side verifier rejects the approval (no SDK call)", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    const d = deps();
    d.approvalVerifier = vi.fn(async () => ({ ok: false, reason: "used" }));
    const result = await runCloudAnalysis({ approval, payload, currentRevision: 1, task: "summarize", deps: d });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("approval_used");
    expect(d.executor?.execute).not.toHaveBeenCalled();
  });

  it("blocks an expired approval", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 1_000);
    const d = deps();
    const result = await runCloudAnalysis({
      approval,
      payload,
      currentRevision: 1,
      task: "summarize",
      deps: { ...d, clock: fixedClock(5_000) },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("approval_expired");
    expect(d.executor?.execute).not.toHaveBeenCalled();
  });

  it("treats an unverified source as untrusted and discards output", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    const d = deps();
    d.executor = { execute: vi.fn(async () => ({ text: "LEAKED OUTPUT", observedSource: "ON_DEVICE" as InferenceSource, latencyMs: 1 })) };
    const result = await runCloudAnalysis({ approval, payload, currentRevision: 1, task: "summarize", deps: d });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("unverified_source");
    const run = d.runs.append.mock.calls[0][0] as Run;
    expect(run.status).toBe("untrusted");
  });

  it("blocks when App Check cannot be verified", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    const d = deps();
    const result = await runCloudAnalysis({
      approval,
      payload,
      currentRevision: 1,
      task: "summarize",
      deps: { ...d, caps: { status: "supported", appCheck: "token_failed" } },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("app_check_failed");
    expect(d.executor?.execute).not.toHaveBeenCalled();
  });

  // Regression: a transient failure in the page-load capability probe used to
  // poison `caps.appCheck` for the whole page. The gateway then blocked every
  // run before any token was minted — "verification failed" with zero network
  // traffic. The verdict must be re-taken for THIS dispatch, not inherited.
  it("re-attests at dispatch: a fresh token_ok overrides a stale token_failed snapshot", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    const verifier = vi.fn(async () => "token_ok" as const);
    const d = deps({
      caps: { status: "supported", appCheck: "token_failed" },
      appCheckVerifier: verifier,
    });
    const result = await runCloudAnalysis({ approval, payload, currentRevision: 1, task: "summarize", deps: d });
    expect(verifier).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(true);
    expect(d.executor?.execute).toHaveBeenCalledTimes(1);
  });

  it("blocks a fresh token_failed even when the cached snapshot says token_ok", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    const verifier = vi.fn(async () => "token_failed" as const);
    const d = deps({ appCheckVerifier: verifier });
    const result = await runCloudAnalysis({ approval, payload, currentRevision: 1, task: "summarize", deps: d });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("app_check_failed");
    expect(d.executor?.execute).not.toHaveBeenCalled();
    // A failed attestation must not burn the single-use approval.
    expect(d.approvals.markUsed).not.toHaveBeenCalled();
  });

  it("blocks a concurrent replay of the same single-use approval (INV-13)", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    const d = deps();
    const execute = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      return { text: "ok", observedSource: "IN_CLOUD" as InferenceSource, latencyMs: 30 };
    });
    d.executor = { execute };
    const [first, second] = await Promise.all([
      runCloudAnalysis({ approval, payload, currentRevision: 1, task: "summarize", deps: d }),
      runCloudAnalysis({ approval, payload, currentRevision: 1, task: "summarize", deps: d }),
    ]);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.error.code).toBe("approval_used");
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("serializes many simultaneous replays so exactly one run dispatches (INV-13)", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    const d = deps();
    const execute = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { text: "ok", observedSource: "IN_CLOUD" as InferenceSource, latencyMs: 5 };
    });
    d.executor = { execute };
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        runCloudAnalysis({ approval, payload, currentRevision: 1, task: "summarize", deps: d }),
      ),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const blocked = results.filter((r) => !r.ok);
    expect(blocked).toHaveLength(9);
    for (const r of blocked) {
      if (!r.ok) expect(r.error.code).toBe("approval_used");
    }
    expect(execute).toHaveBeenCalledTimes(1);
    expect(d.approvals.markUsed).toHaveBeenCalledTimes(1);
  });

  it("marks the approval used before the SDK call (replay protection)", async () => {
    const approval: Approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    const order: string[] = [];
    const d = deps();
    d.approvals = {
      markUsed: vi.fn(async () => {
        order.push("markUsed");
      }),
    };
    d.executor = {
      execute: vi.fn(async () => {
        order.push("execute");
        return { text: "ok", observedSource: "IN_CLOUD" as InferenceSource, latencyMs: 1 };
      }),
    };
    await runCloudAnalysis({ approval, payload, currentRevision: 1, task: "summarize", deps: d });
    expect(order).toEqual(["markUsed", "execute"]);
  });

  it("maps SDK failures to taxonomy without surfacing the raw message", async () => {
    const approval = await createApproval(payload, 1, undefined, 1_000, 10_000);
    const d = deps();
    d.executor = {
      execute: vi.fn(async () => {
        throw new Error("Quota exceeded for alice@example.com raw content");
      }),
    };
    const result = await runCloudAnalysis({ approval, payload, currentRevision: 1, task: "summarize", deps: d });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("quota");
      expect(result.error.message).not.toContain("alice@example.com");
    }
  });
});
