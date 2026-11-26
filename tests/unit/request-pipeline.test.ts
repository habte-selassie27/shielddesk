import { describe, it, expect } from "vitest";
import { decidePolicy, allowedModes, buildTrace, policyLabel } from "@/src/features/requestPipeline";
import type { Run } from "@/src/domain/types";

describe("shared privacy-aware request pipeline", () => {
  it("blocks original content everywhere except strict local", () => {
    const blocked = decidePolicy({ policy: "sanitized_hybrid", originalPresent: true, sanitized: false, approved: true });
    expect(blocked.allow).toBe(false);
    expect(blocked.reason).toMatch(/Original/);
  });

  it("requires approval in manual mode and allows approved payloads", () => {
    const pending = decidePolicy({ policy: "manual_approval", originalPresent: false, sanitized: true, approved: false });
    expect(pending).toMatchObject({ allow: false, requiresApproval: true });
    const approved = decidePolicy({ policy: "manual_approval", originalPresent: false, sanitized: true, approved: true });
    expect(approved.allow).toBe(true);
  });

  it("never permits cloud modes under strict local", () => {
    expect(allowedModes("strict_local")).toEqual(["only_on_device"]);
    expect(allowedModes("sanitized_hybrid")).toContain("only_in_cloud");
  });

  it("labels policies and builds a trace from real run data", () => {
    expect(policyLabel("strict_local")).toBe("Strict Local");
    const run: Run = {
      id: "run_12345678", policy: "approved-hybrid", observedMode: "cloud", status: "succeeded",
      createdAt: 1000, task: "cloud_analysis", requestedMode: "only_in_cloud",
      observedSource: "IN_CLOUD", inputChars: 100,
    };
    const trace = buildTrace(run, []);
    expect(trace[0].label).toBe("Request created");
    expect(trace.some((s) => s.label === "Inference source observed" && s.detail.includes("IN_CLOUD"))).toBe(true);
    expect(trace[trace.length - 1].label).toBe("Result returned");
  });
});
