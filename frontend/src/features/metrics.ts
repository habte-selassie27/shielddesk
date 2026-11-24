// src/features/metrics.ts

import type { Run, Mode } from "@/src/domain/types";

export interface Metrics {
  totalRuns: number;
  completedRuns: number;
  blockedRuns: number;
  failedRuns: number;
  observedLocal: number;
  observedCloud: number;
  observedUnknown: number;
  medianLatencyMs: Record<Mode, number | null>;
}

export function aggregateMetrics(runs: Run[]): Metrics {
  const completed = runs.filter((r) => r.status === "completed" || r.status === "succeeded");
  const blocked = runs.filter((r) => r.status === "blocked" || r.status === "untrusted");
  const failed = runs.filter((r) => r.status === "failed");
  const latency = (r: Run) => r.latencyMs ?? r.durationMs ?? 0;
  const localRuns = completed.filter((r) => r.observedMode === "local").map(latency);
  const cloudRuns = completed.filter((r) => r.observedMode === "cloud").map(latency);
  const unknownRuns = completed.filter((r) => r.observedMode === "unknown").map(latency);

  const median = (arr: number[]) => {
    if (arr.length === 0) return null;
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    if (s.length % 2 === 0) return Math.round((s[mid - 1] + s[mid]) / 2);
    return s[mid];
  };

  return {
    totalRuns: runs.length,
    completedRuns: completed.length,
    blockedRuns: blocked.length,
    failedRuns: failed.length,
    observedLocal: localRuns.length,
    observedCloud: cloudRuns.length,
    observedUnknown: unknownRuns.length,
    medianLatencyMs: {
      local: median(localRuns),
      cloud: median(cloudRuns),
      unknown: median(unknownRuns),
    },
  };
}
