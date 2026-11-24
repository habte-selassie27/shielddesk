// src/privacy/scanner.ts
// Deterministic, browser-local sensitive-entity detection.
// Every detector returns a character span into the original document so findings
// can be validated against the source before they are displayed or redacted.

import type { Confidence, Finding, FindingCategory } from "@/src/domain/types";
import { ALL_CATEGORIES, CATEGORY_META, CATEGORY_SEVERITY, isLockedFinding } from "@/src/privacy/categories";

export interface ScanOptions {
  enabled?: FindingCategory[];
  customTerms?: string[];
}

interface Candidate {
  start: number;
  end: number;
  category: FindingCategory;
  confidence: Confidence;
  reason: string;
  priority: number;
  source?: Finding["source"];
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{2,4}(?:[\s.-]\d{2,4}){1,4}/g;
const IBAN_RE = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g;
const CARD_RE = /\b(?:\d[ -]?){12,18}\d\b/g;
const IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/g;
const LABELLED_ID_RE =
  /\b(?:account(?:\s*(?:no|number|#))?|acct|invoice(?:\s*(?:no|number|#))?|policy(?:\s*(?:no|number|#))?|customer(?:\s*(?:no|number|#))?)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,})\b/gi;
const FINANCE_RE =
  /(?:[$€£¥]|ETB|USD|EUR|GBP)\s?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{1,2})?|\b\d{1,3}(?:[,\s]\d{3})+(?:\.\d{1,2})?\s?(?:EUR|USD|GBP|ETB)\b/gi;
const LABELLED_SECRET_RE =
  /\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key)\s*[:=]\s*"?([^\s",;]{4,})/gi;
const SECRET_RES = [
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{10,}\b/g,
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bAIZA[0-9A-Za-z_-]{30,}\b/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
  /\bAKIX[0-9A-Z]{16}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
];
const TITLE_NAME_RE = /\b(?:Mr|Mrs|Ms|Dr|Prof)\.?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/g;
const SALUTATION_NAME_RE = /\b(?:Dear|Sincerely|Regards,?|Attention:?)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/g;
const PARTY_NAME_RE = /\bbetween\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\s+and\s+/g;
const SIGNED_NAME_RE = /\b(?:signed by|prepared by|employee:?|candidate:?)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/gi;

const PRIORITY: Record<FindingCategory, number> = {
  secret: 100,
  email: 95,
  iban: 92,
  card: 90,
  identifier: 85,
  ip: 70,
  finance: 60,
  custom: 66,
  name: 45,
  phone: 40,
  address: 40,
  medical: 40,
  manual: 80,
  model: 75,
};

const PHONE_DATE_RE = /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/;

export function luhnValid(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  const parity = digits.length % 2;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[i]);
    if (i % 2 === parity) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

export function isValidIban(value: string): boolean {
  const compact = value.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact)) return false;
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const numeric = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of numeric) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1;
}

function validIpv4(value: string): boolean {
  const parts = value.split(".");
  return parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
}

function validPhone(raw: string): boolean {
  if (PHONE_DATE_RE.test(raw.trim())) return false;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return false;
  const separators = (raw.match(/[\s.()-]/g) ?? []).length;
  const explicit = raw.startsWith("+") || raw.includes("(");
  return explicit || separators >= 2;
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

function pushMatches(
  out: Candidate[],
  text: string,
  re: RegExp,
  category: FindingCategory,
  confidence: Confidence,
  reason: string,
  validate?: (raw: string) => boolean,
): void {
  re.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match[0].length === 0) {
      re.lastIndex += 1;
      continue;
    }
    if (validate && !validate(match[0])) continue;
    out.push({
      start: match.index,
      end: match.index + match[0].length,
      category,
      confidence,
      reason,
      priority: PRIORITY[category],
    });
  }
}

function pushCapturedMatches(
  out: Candidate[],
  text: string,
  re: RegExp,
  category: FindingCategory,
  confidence: Confidence,
  reason: string,
  group = 1,
): void {
  re.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const captured = match[group];
    if (!captured) continue;
    // Locate the capture group inside the full match rather than the whole text,
    // so repeated values still map to the correct occurrence.
    const offsetInMatch = match[0].lastIndexOf(captured);
    const start = match.index + Math.max(0, offsetInMatch);
    out.push({
      start,
      end: start + captured.length,
      category,
      confidence,
      reason,
      priority: PRIORITY[category],
    });
  }
}

function detectCandidates(text: string, options: ScanOptions): Candidate[] {
  const candidates: Candidate[] = [];
  const enabled = new Set(options.enabled ?? ALL_CATEGORIES);

  if (enabled.has("email")) {
    pushMatches(candidates, text, EMAIL_RE, "email", "high", "Email format");
  }
  if (enabled.has("secret")) {
    for (const re of SECRET_RES) {
      pushMatches(candidates, text, re, "secret", "high", "Known credential prefix");
    }
    pushCapturedMatches(candidates, text, LABELLED_SECRET_RE, "secret", "high", "Labelled credential value");
  }
  if (enabled.has("iban")) {
    const before = candidates.length;
    pushMatches(candidates, text, IBAN_RE, "iban", "high", "IBAN mod-97 checksum", isValidIban);
    // Discard IBAN matches that are actually card numbers with spaces.
    candidates.splice(
      before,
      candidates.length - before,
      ...candidates.slice(before).filter((c) => !luhnValid(text.slice(c.start, c.end))),
    );
  }
  if (enabled.has("card")) {
    pushMatches(candidates, text, CARD_RE, "card", "high", "Payment card Luhn checksum", luhnValid);
  }
  if (enabled.has("ip")) {
    pushMatches(candidates, text, IPV4_RE, "ip", "high", "IPv4 address", validIpv4);
  }
  if (enabled.has("identifier")) {
    pushMatches(candidates, text, SSN_RE, "identifier", "high", "US SSN pattern");
    pushCapturedMatches(candidates, text, LABELLED_ID_RE, "identifier", "high", "Labelled account identifier");
  }
  if (enabled.has("finance")) {
    pushMatches(candidates, text, FINANCE_RE, "finance", "medium", "Currency amount");
  }
  if (enabled.has("phone")) {
    pushMatches(candidates, text, PHONE_RE, "phone", "medium", "Phone-shaped digit group", validPhone);
  }
  if (enabled.has("name")) {
    pushCapturedMatches(candidates, text, TITLE_NAME_RE, "name", "medium", "Personal title cue");
    pushCapturedMatches(candidates, text, SALUTATION_NAME_RE, "name", "low", "Salutation cue");
    pushCapturedMatches(candidates, text, PARTY_NAME_RE, "name", "low", "Contract party cue");
    pushCapturedMatches(candidates, text, SIGNED_NAME_RE, "name", "low", "Signature cue");
  }
  if (enabled.has("custom")) {
    for (const term of options.customTerms ?? []) {
      const needle = term.trim();
      if (needle.length < 2) continue;
      const haystack = text.toLowerCase();
      const target = needle.toLowerCase();
      let from = 0;
      while (from <= haystack.length) {
        const idx = haystack.indexOf(target, from);
        if (idx === -1) break;
        candidates.push({
          start: idx,
          end: idx + needle.length,
          category: "custom",
          confidence: "medium",
          reason: "Custom policy term",
          priority: PRIORITY.custom,
        });
        from = idx + Math.max(1, needle.length);
      }
    }
  }

  return candidates;
}

export function assignPlaceholders(findings: Finding[]): Finding[] {
  const counters = new Map<FindingCategory, number>();
  const byValue = new Map<string, string>();
  return findings.map((f) => {
    const key = `${f.category}::${(f.value ?? f.id).toLowerCase()}`;
    let placeholder = byValue.get(key);
    if (!placeholder) {
      const next = (counters.get(f.category) ?? 0) + 1;
      counters.set(f.category, next);
      placeholder = `[${CATEGORY_META[f.category].short}_${next}]`;
      byValue.set(key, placeholder);
    }
    return { ...f, replacement: placeholder };
  });
}

export function scanText(text: string, options: ScanOptions = {}): Finding[] {
  if (!text) return [];
  const candidates = detectCandidates(text, options);

  // Prefer higher-confidence detectors, then longer spans, then earlier spans.
  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const lengthDiff = b.end - b.start - (a.end - a.start);
    if (lengthDiff !== 0) return lengthDiff;
    return a.start - b.start;
  });

  const accepted: Candidate[] = [];
  for (const candidate of candidates) {
    if (accepted.some((existing) => overlaps(existing, candidate))) continue;
    accepted.push(candidate);
  }
  accepted.sort((a, b) => a.start - b.start);

  const findings: Finding[] = accepted.map((c) => ({
    id: `${c.category}-${c.start}-${c.end}`,
    start: c.start,
    end: c.end,
    category: c.category,
    replacement: "",
    source: c.source ?? "rule",
    accepted: true,
    confidence: c.confidence,
    reason: c.reason,
    value: text.slice(c.start, c.end),
    severity: CATEGORY_SEVERITY[c.category],
    locked: isLockedFinding(c.category),
  }));

  return assignPlaceholders(findings);
}

export function acceptedFindings(findings: Finding[]): Finding[] {
  return findings.filter((f) => f.accepted !== false);
}

/**
 * Findings that will actually be redacted. Locked findings stay enabled until the
 * explicit UNLOCK path has run and written an audit event (INV-05).
 */
export function effectiveFindings(findings: Finding[]): Finding[] {
  return findings.filter(
    (f) => f.accepted !== false || (f.locked === true && f.unlocked !== true),
  );
}

export function applyRedactions(
  text: string,
  findings: Finding[],
): { sanitized: string; mapping: Map<string, string> } {
  const sorted = effectiveFindings(findings)
    .filter((f) => f.start >= 0 && f.end <= text.length && f.start < f.end)
    .sort((a, b) => a.start - b.start);

  let cursor = 0;
  let sanitized = "";
  const mapping = new Map<string, string>();
  for (const finding of sorted) {
    if (finding.start < cursor) continue; // defensive: never apply overlapping spans
    sanitized += text.slice(cursor, finding.start);
    sanitized += finding.replacement;
    mapping.set(finding.replacement, text.slice(finding.start, finding.end));
    cursor = finding.end;
  }
  sanitized += text.slice(cursor);
  return { sanitized, mapping };
}

/** Merge model-proposed findings with reviewed rule findings without shifting them. */
export function mergeFindings(existing: Finding[], incoming: Finding[], text: string): Finding[] {
  const valid = validateFindings(text, incoming).map((finding) => ({
    ...finding,
    severity: finding.severity ?? CATEGORY_SEVERITY[finding.category],
    locked: finding.locked ?? isLockedFinding(finding.category),
  }));
  const merged = [...existing];
  for (const finding of valid) {
    if (merged.some((f) => overlaps(f, finding))) continue;
    merged.push(finding);
  }
  merged.sort((a, b) => a.start - b.start);
  return assignPlaceholders(merged);
}

export function validateFindings(text: string, findings: Finding[]): Finding[] {
  const seen = new Set<string>();
  return findings.filter((f) => {
    const valid = Number.isInteger(f.start) && Number.isInteger(f.end) && f.start >= 0 && f.end <= text.length && f.start < f.end;
    if (!valid) return false;
    const key = `${f.start}-${f.end}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function redactionStats(findings: Finding[]): {
  total: number;
  accepted: number;
  rejected: number;
  byCategory: Partial<Record<FindingCategory, number>>;
} {
  const byCategory: Partial<Record<FindingCategory, number>> = {};
  let accepted = 0;
  for (const f of findings) {
    if (f.accepted === false) continue;
    accepted += 1;
    byCategory[f.category] = (byCategory[f.category] ?? 0) + 1;
  }
  return { total: findings.length, accepted, rejected: findings.length - accepted, byCategory };
}

/**
 * Re-scan sanitized text to catch values that survived redaction.
 * Used as an approval gate: a payload with remaining enabled entities is blocked.
 */
export function residualFindings(sanitized: string, options: ScanOptions): Finding[] {
  return scanText(sanitized, options).filter((f) => f.accepted !== false);
}
