// src/features/benchmark.ts
// Deterministic synthetic-corpus evaluation. All values are fictional test data.
// Results are COMPUTED from the real detectors, never hard-coded.

import type { FindingCategory } from "../domain/types";
import { scanText, applyRedactions } from "../privacy/scanner";

export interface CorpusEntity {
  type: FindingCategory;
  value: string;
  start: number;
  end: number;
}

interface SyntheticDoc {
  id: string;
  genre: string;
  text: string;
  entities: CorpusEntity[];
}

const TEMPLATES: Record<string, (i: number) => Array<{ type: FindingCategory; value: string }>> = {
  vendor: (i) => [
    { type: "email", value: `contact${i}@northwind.example` },
    { type: "phone", value: `+1 (555) 01${String(i % 10)}2-3${String(i % 10)}45` },
    { type: "iban", value: "DE89 3704 0044 0532 0130 00" },
    { type: "card", value: "4111 1111 1111 1111" },
    { type: "secret", value: `sk-TEST-SHORT${i}ABCDEF123456` },
    { type: "ip", value: "203.0.113.42" },
    { type: "identifier", value: "123-45-6789" },
    { type: "name", value: `Ms. Selam Tadesse${i === 0 ? "" : ""}` },
  ],
  hr: (i) => [
    { type: "email", value: `hr${i}@clinic.example` },
    { type: "phone", value: `+44 20 7946 0${String(i % 10)}58` },
    { type: "identifier", value: `${100 + i}-45-6789` },
    { type: "name", value: `Mr. Daniel Alemu` },
  ],
  email: (i) => [
    { type: "email", value: `analyst${i}@brightpath.example` },
    { type: "ip", value: `10.12.4.${i + 1}` },
    { type: "secret", value: `ghp-X-SHORT${i}ABCDEFGHIJKLMNOPQRSTUVWXYZ` },
    { type: "card", value: "5500 0000 0000 0004" },
  ],
};

const HARD_NEGATIVES = [
  "Invoice date 2026-11-10",
  "Order INV-2026-0042 for internal tracking",
  "Terms Of Service applies",
  "Reference 12345 only",
];

export function buildCorpus(): SyntheticDoc[] {
  const docs: SyntheticDoc[] = [];
  for (const genre of Object.keys(TEMPLATES)) {
    for (let i = 1; i <= 8; i += 1) {
      const entities = TEMPLATES[genre](i);
      const sentences = [
        `${genre.toUpperCase()} RECORD ${i}`,
        `This synthetic document is used for detector evaluation only.`,
        ...entities.map((e) => `Field: ${e.value} end.`),
        ...HARD_NEGATIVES,
      ];
      const text = sentences.join("\n");
      const labels: CorpusEntity[] = entities.map((e) => {
        const start = text.indexOf(e.value);
        return { type: e.type, value: e.value, start, end: start + e.value.length };
      });
      docs.push({ id: `${genre}_${String(i).padStart(3, "0")}`, genre, text, entities: labels });
    }
  }
  return docs;
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  const intersection = Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
  const union = Math.max(a.end, b.end) - Math.min(a.start, b.start);
  return union > 0 && intersection / union >= 0.5;
}

export interface DetectorMetric {
  type: FindingCategory;
  groundTruth: number;
  detected: number;
  truePositives: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface FailureCase {
  docId: string;
  type: FindingCategory;
  masked: string;
  reason: string;
}

export interface BenchmarkResult {
  generatedAt: string;
  corpusSize: number;
  method: string;
  metrics: DetectorMetric[];
  leakRate: number;
  leakCount: number;
  totalEntities: number;
  failures: FailureCase[];
}

export function computeBenchmark(): BenchmarkResult {
  const docs = buildCorpus();
  const byType = new Map<FindingCategory, { gt: number; predicted: number; tp: number }>();
  const failures: FailureCase[] = [];
  let leaks = 0;
  let totalEntities = 0;

  for (const doc of docs) {
    const findings = scanText(doc.text);
    for (const entity of doc.entities) {
      totalEntities += 1;
      const row = byType.get(entity.type) ?? { gt: 0, predicted: 0, tp: 0 };
      row.gt += 1;
      const match = findings.some((f) => f.category === entity.type && overlaps(f, entity));
      if (match) row.tp += 1;
      else if (failures.length < 10) {
        failures.push({
          docId: doc.id,
          type: entity.type,
          masked: `${entity.value.slice(0, 2)}…(${entity.value.length} chars)`,
          reason: "No detector of this category overlapped the labeled span.",
        });
      }
      byType.set(entity.type, row);
    }
    for (const finding of findings) {
      const row = byType.get(finding.category) ?? { gt: 0, predicted: 0, tp: 0 };
      row.predicted += 1;
      byType.set(finding.category, row);
    }
    const { sanitized } = applyRedactions(doc.text, findings);
    for (const entity of doc.entities) {
      if (sanitized.includes(entity.value)) leaks += 1;
    }
  }

  const metrics: DetectorMetric[] = Array.from(byType.entries())
    .map(([type, row]) => {
      const precision = row.predicted === 0 ? 0 : row.tp / row.predicted;
      const recall = row.gt === 0 ? 0 : row.tp / row.gt;
      const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
      return { type, groundTruth: row.gt, detected: row.predicted, truePositives: row.tp, precision, recall, f1 };
    })
    .sort((a, b) => a.type.localeCompare(b.type));

  return {
    generatedAt: new Date().toISOString(),
    corpusSize: docs.length,
    method: `${docs.length} deterministic synthetic documents, span-overlap IoU >= 0.5, rule detector v1.`,
    metrics,
    leakRate: totalEntities === 0 ? 0 : leaks / totalEntities,
    leakCount: leaks,
    totalEntities,
    failures,
  };
}
