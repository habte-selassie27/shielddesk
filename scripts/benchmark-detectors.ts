// scripts/benchmark-detectors.ts
// Computes detector precision/recall/F1 and redaction leak rate from the real
// detectors and the deterministic synthetic corpus. Results are never hard-coded.

import { writeFileSync } from "node:fs";
import { computeBenchmark } from "../frontend/src/features/benchmark";

const result = computeBenchmark();
writeFileSync("benchmark-results.json", `${JSON.stringify(result, null, 2)}\n`);
console.log(
  `Wrote benchmark-results.json: ${result.metrics.length} types, ${result.totalEntities} labeled entities, leak rate ${(result.leakRate * 100).toFixed(1)}%`,
);
