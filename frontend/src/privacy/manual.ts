// src/privacy/manual.ts
// User-selected sensitive spans. Manual findings never leave the device as
// originals; they enter the normal redaction pipeline like any other finding.

import type { Finding } from "@/src/domain/types";
import { CATEGORY_SEVERITY } from "@/src/privacy/categories";

export function createManualFinding(text: string, start: number, end: number, label: string): Finding {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > text.length || start >= end) {
    throw new Error("manual span is out of range");
  }
  const safe = label.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "REDACTED";
  return {
    id: `manual-${start}-${end}`,
    start,
    end,
    category: "manual",
    replacement: `[${safe}_1]`,
    source: "manual",
    accepted: true,
    confidence: "high",
    reason: `Manually selected span: ${label}`.slice(0, 120),
    value: text.slice(start, end),
    severity: CATEGORY_SEVERITY.manual,
    locked: false,
  };
}
