// scripts/gen-synthetic-corpus.ts
// Regenerates the deterministic synthetic corpus with ground-truth spans (Infra.md §11.1).
// Synthetic data only — no real people, companies or credentials.

import { mkdirSync, writeFileSync } from "node:fs";
import { buildCorpus } from "../frontend/src/features/benchmark";

const corpus = buildCorpus();
mkdirSync("tests/fixtures/corpus", { recursive: true });
writeFileSync(
  "tests/fixtures/corpus/synthetic.json",
  `${JSON.stringify({ seed: 2026, note: "All values are synthetic test data.", documents: corpus }, null, 2)}\n`,
);
console.log(`Wrote ${corpus.length} synthetic documents to tests/fixtures/corpus/synthetic.json`);
