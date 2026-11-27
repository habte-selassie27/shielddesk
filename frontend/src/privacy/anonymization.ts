// src/privacy/anonymization.ts
// Replacement strategies. The placeholder map stays local (INV-18); full
// removal and user-defined labels are explicit user actions, never automatic.

import type { Finding } from "@/src/domain/types";

export type ReplacementStrategy =
  | { kind: "placeholder" }
  | { kind: "label"; label: string }
  | { kind: "remove" };

export function setReplacement(findings: Finding[], ids: string[], strategy: ReplacementStrategy): Finding[] {
  const targets = new Set(ids);
  return findings.map((finding) => {
    if (!targets.has(finding.id) || finding.locked) return finding;
    if (strategy.kind === "remove") return { ...finding, replacement: "" };
    if (strategy.kind === "label") {
      const label = strategy.label.trim().slice(0, 64);
      if (!label) return finding;
      return { ...finding, replacement: label };
    }
    return finding; // placeholder already assigned by the scanner
  });
}
