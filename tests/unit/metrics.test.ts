import { describe, it, expect } from "vitest";
import { aggregateMetrics } from "@/src/features/metrics";

describe("metrics", () => {
  it("derives counts from records", () => {
    const runs = [
      { id: "1", policy: "approved-hybrid" as const, observedMode: "cloud" as const, status: "completed" as const, durationMs: 100, createdAt: 1 },
      { id: "2", policy: "local-only" as const, observedMode: "local" as const, status: "completed" as const, durationMs: 50, createdAt: 2 },
      { id: "3", policy: "approved-hybrid" as const, observedMode: "unknown" as const, status: "blocked" as const, createdAt: 3 },
    ];
    const m = aggregateMetrics(runs);
    expect(m.totalRuns).toBe(3);
    expect(m.completedRuns).toBe(2);
    expect(m.blockedRuns).toBe(1);
    expect(m.observedCloud).toBe(1);
    expect(m.observedLocal).toBe(1);
    expect(m.medianLatencyMs.local).toBe(50);
  });
  it("no fabricated metrics when empty", () => {
    const m = aggregateMetrics([]);
    expect(m.totalRuns).toBe(0);
    expect(m.medianLatencyMs.cloud).toBeNull();
  });
});
