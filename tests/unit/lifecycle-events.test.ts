import { describe, it, expect } from "vitest";
import { runInferenceRequest } from "@/src/inference/gateway";
import { buildTrace } from "@/src/features/requestPipeline";
import type { AuditEvent, CapabilityStatus, Run } from "@/src/domain/types";

const caps: CapabilityStatus = { status: "supported", appCheck: "token_ok" };

describe("persisted request lifecycle (master prompt §5 / INV-13)", () => {
  it("writes discrete stages that all carry the same request id", async () => {
    const events: AuditEvent[] = [];
    const runs: Run[] = [];
    const result = await runInferenceRequest({
      requestId: "req_lifecycle_1",
      mode: "prefer_on_device",
      task: "summarize",
      text: "Explain hybrid inference in one sentence.",
      sensitivity: "non_sensitive",
      policy: "sanitized_hybrid",
      declaredNonSensitive: true,
      findingsCount: 0,
      redactionCount: 0,
      caps,
      runs: { append: async (r) => { runs.push(r); } },
      audit: { append: async (e) => { events.push({ ...e, id: `a${events.length}`, at: e.at ?? 1 }); } },
      executor: { execute: async () => ({ text: "ok", observedSource: "IN_CLOUD", latencyMs: 10 }) },
    });
    expect(result.ok).toBe(true);
    const types = events.map((e) => e.type);
    expect(types).toEqual(expect.arrayContaining([
      "request-created", "scan-completed", "sanitized", "policy-decision",
      "inference-started", "source-observed", "cloud-fallback", "result-delivered", "inference",
    ]));
    expect(events.every((e) => e.meta?.requestId === "req_lifecycle_1")).toBe(true);
  });

  it("reconstructs those stages in the Inspector trace with real timestamps", () => {
    const at = 1_000;
    const run: Run = {
      id: "run_lifecycle", requestId: "req_lifecycle_1", policy: "approved-hybrid",
      observedMode: "cloud", observedSource: "IN_CLOUD", status: "succeeded",
      requestedMode: "prefer_on_device", privacyPolicy: "sanitized_hybrid",
      fallback: true, createdAt: at, latencyMs: 10, inputChars: 40, outputChars: 2,
    };
    const events: AuditEvent[] = [
      { id: "a1", type: "request-created", severity: "info", message: "request", at, meta: { requestId: "req_lifecycle_1" } },
      { id: "a2", type: "scan-completed", severity: "info", message: "scan", at: at + 1, meta: { requestId: "req_lifecycle_1" } },
      { id: "a3", type: "sanitized", severity: "info", message: "sanitized", at: at + 2, meta: { requestId: "req_lifecycle_1" } },
      { id: "a4", type: "policy-decision", severity: "info", message: "policy", at: at + 3, meta: { requestId: "req_lifecycle_1" } },
      { id: "a5", type: "approval-recorded", severity: "info", message: "approval", at: at + 4, meta: { requestId: "req_lifecycle_1" } },
      { id: "a6", type: "cloud-fallback", severity: "info", message: "fallback", at: at + 5, meta: { requestId: "req_lifecycle_1" } },
    ];
    const trace = buildTrace(run, events);
    const stages = trace.map((step) => step.stage);
    expect(stages).toContain("sanitized");
    expect(stages).toContain("policy");
    expect(stages).toContain("approved");
    expect(trace.filter((s) => s.stage === "observed").length).toBeGreaterThanOrEqual(2);
    expect(trace[0].label).toBe("Request created");
    expect(trace[trace.length - 1].label).toBe("Result returned");
  });
});
