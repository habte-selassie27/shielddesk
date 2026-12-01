// src/privacy/scanner.ts
// Deterministic, browser-local sensitive-entity detection.
// Every detector returns a character span into the original document so findings
// can be validated against the source before they are displayed or redacted.

import type { Confidence, Finding, FindingCategory } from "@/src/domain/types";
import { ALL_CATEGORIES, CATEGORY_META, CATEGORY_SEVERITY, isLockedFinding } from "@/src/privacy/categories";
import { EXTRA_DETECTORS, runExtraDetectors, type Detector } from "@/src/privacy/detectors";
import { mapSpanBack, normalizeNfc } from "@/src/privacy/normalize";

export interface ScanOptions {
  enabled?: FindingCategory[];
  customTerms?: string[];
  /** Modular recognizers (IPv6, PEM keys, tokens, user rules). */
  detectors?: Detector[];
  /** Injectable clock for deterministic tests; defaults to Date.now(). */
  now?: number;
}

interface Candidate {
  start: number;
  end: number;
  category: FindingCategory;
  confidence: Confidence;
  reason: string;
  priority: number;
  source?: Finding["source"];
  detectorId: string;
  validation: NonNullable<Finding["validation"]>;
}

interface DetectorMeta {
  detectorId?: string;
  validation?: NonNullable<Finding["validation"]>;
}

/** Versioned identities for every built-in recognizer. Changing behavior bumps the version. */
export const DETECTOR_IDS: Record<FindingCategory, string> = {
  email: "regex.email.v1",
  phone: "regex.phone.v1",
  iban: "regex.iban.mod97.v1",
  card: "regex.card.luhn.v1",
  ip: "regex.ipv4.v1",
  secret: "regex.secret.v1",
  identifier: "regex.identifier.v1",
  finance: "regex.finance.v1",
  name: "heuristic.name.v1",
  address: "regex.address.v1",
  medical: "model.medical.v1",
  custom: "policy.custom-terms.v1",
  manual: "manual.span.v1",
  model: "on-device.suggestion.v1",
};

const DEFAULT_VALIDATION: Record<FindingCategory, NonNullable<Finding["validation"]>> = {
  email: "pattern-only",
  phone: "validated",
  iban: "validated",
  card: "validated",
  ip: "validated",
  secret: "pattern-only",
  identifier: "validated",
  finance: "pattern-only",
  name: "heuristic",
  address: "pattern-only",
  medical: "not_applicable",
  custom: "pattern-only",
  manual: "not_applicable",
  model: "not_applicable",
};

// A single character class for the candidate avoids nested-quantifier
// backtracking; structure is verified in linear time by validEmail().
// The ASCII form is used for the common case: V8's Unicode property escapes are
// dramatically slower on very long inputs (a 200 KB ReDoS fixture took 16 s).
const EMAIL_RE = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-][A-Za-z0-9.-]{1,251}[A-Za-z0-9-]/g;
const UNICODE_EMAIL_RE = /[\p{L}\p{N}._%+-]{1,64}@[A-Za-z0-9-][A-Za-z0-9.-]{1,251}[A-Za-z0-9-]/gu;
const PHONE_RE = /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{2,4}(?:[\s.-]\d{2,4}){1,4}/g;
const IBAN_RE = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g;
const CARD_RE = /\b(?:\d[ -]?){12,18}\d\b/g;
const IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/g;
const LABELLED_ID_RE =
  /\b(?:account(?:\s*(?:no|number|id|#))?|acct|invoice(?:\s*(?:no|number|#))?|policy(?:\s*(?:no|number|#))?|customer(?:\s*(?:no|number|id|#))?)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,})\b/gi;
const FINANCE_RE =
  /(?:[$€£¥]|ETB|USD|EUR|GBP)\s?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{1,2})?|\b\d{1,3}(?:[,\s]\d{3})+(?:\.\d{1,2})?\s?(?:EUR|USD|GBP|ETB)\b/gi;
const LABELLED_SECRET_RE =
  /\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key)\s*[:=]\s*"?([^\s",;]{4,})/gi;
const SECRET_RES = [
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{10,}\b/g,
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}\b/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
];

// Words that follow a name cue in ordinary prose but are not personal names.
// The cue patterns are case-insensitive (forms use `Employee:` and `EMPLOYEE:`),
// so without this guard the /i flag lets boilerplate through: "signed by both
// Parties" and "Dear All Staff" were both reported as people.
const NAME_STOPWORDS = new Set([
  "all", "any", "both", "each", "either", "every", "our", "such", "the", "their",
  "these", "this", "those", "your",
  "board", "candidate", "client", "committee", "company", "contractor", "customer",
  "department", "employee", "employer", "management", "party", "parties", "provider",
  "recipient", "sender", "supplier", "team", "vendor",
]);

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
  // Repeated single digits (e.g. 0000…) satisfy Luhn but are not card numbers.
  if (/^(\d)\1+$/.test(digits)) return false;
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

/**
 * Cut a cue capture down to the person's actual name.
 *
 * The cue may be case-insensitive, but a name may not: every kept word has to be
 * Title Case and absent from NAME_STOPWORDS. Greedy matching can also pull the
 * following lowercase word into the capture ("signed by Dana Whitfield and"), so
 * the accepted span stops at the first word that fails either rule. Returning null
 * is what rejects boilerplate such as "signed by both Parties".
 */
export function normalizePersonName(captured: string): string | null {
  const kept: string[] = [];
  for (const word of captured.trim().split(/\s+/)) {
    if (kept.length >= 3) break;
    if (!/^[A-Z][a-z]+(?:['-][A-Z]?[a-z]+)?$/.test(word)) break;
    if (NAME_STOPWORDS.has(word.toLowerCase())) break;
    kept.push(word);
  }
  return kept.length >= 2 ? kept.join(" ") : null;
}

/** Linear structural validation of an email candidate (no regex backtracking). */
export function validEmail(value: string): boolean {
  const at = value.indexOf("@");
  if (at <= 0 || at !== value.lastIndexOf("@")) return false;
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  if (local.length > 64) return false;
  // Fast ASCII path first; Unicode property escapes are very slow on 100k chars.
  if (!/^[A-Za-z0-9._%+-]+$/.test(local) && !/^[\p{L}\p{N}._%+-]+$/u.test(local)) return false;
  // No separate dot-sanity or domain-length guard is needed here. The candidate
  // regexes require an alphanumeric first and last domain character and already
  // cap the domain at 253 characters, so a leading dot, trailing dot or over-long
  // domain never reaches this function, and ".." always produces an empty label
  // that the label check below rejects. Mutation testing confirmed that dropping
  // the old guard changed no outcome.
  const labels = domain.split(".");
  if (labels.length < 2) return false;
  if (!labels.every((label) => label.length > 0 && label.length <= 63 && /^[A-Za-z0-9-]+$/.test(label))) return false;
  return (labels[labels.length - 1] ?? "").length >= 2;
}

/** US SSN structural rules: never 000/666/9xx area, no 00 group, no 0000 serial. */
export function isValidSsn(value: string): boolean {
  const match = /^(\d{3})-(\d{2})-(\d{4})$/.exec(value.trim());
  if (!match) return false;
  const area = Number(match[1]);
  const group = Number(match[2]);
  const serial = Number(match[3]);
  if (area === 0 || area === 666 || area >= 900) return false;
  if (group === 0 || serial === 0) return false;
  // Well-known advertising dummy number.
  return value.trim() !== "078-05-1120";
}

export function shannonEntropy(value: string): number {
  if (!value) return 0;
  const frequency = new Map<string, number>();
  for (const character of value) frequency.set(character, (frequency.get(character) ?? 0) + 1);
  let entropy = 0;
  for (const count of frequency.values()) {
    const p = count / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

const CREDENTIAL_PREFIX = /^(?:(?:sk|pk|rk)_(?:live|test)_|sk-|AIza|(?:ghp|gho|ghu|ghs|ghr)_|AKIA|xox[baprs]-)/;

/** Entropy floor rejects all-same-character fakes without losing real prefixes (INV-05). */
export function hasCredentialEntropy(value: string): boolean {
  const body = value.replace(CREDENTIAL_PREFIX, "").replace(/[^A-Za-z0-9_-]/g, "");
  if (body.length < 8) return true; // short prefixes are validated by their pattern alone
  return shannonEntropy(body) >= 2.5;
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
  meta?: DetectorMeta,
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
      detectorId: meta?.detectorId ?? DETECTOR_IDS[category],
      validation: meta?.validation ?? DEFAULT_VALIDATION[category],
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
  meta?: DetectorMeta,
  validate?: (captured: string) => boolean,
  normalizeValue?: (captured: string) => string | null,
): void {
  re.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const raw = match[group];
    if (!raw) continue;
    // A normalizer may shorten the capture (see normalizePersonName); the accepted
    // value is always a prefix of the capture, so the span start is unchanged.
    const captured = normalizeValue ? normalizeValue(raw) : raw;
    if (!captured || (validate && !validate(captured))) continue;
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
      detectorId: meta?.detectorId ?? DETECTOR_IDS[category],
      validation: meta?.validation ?? DEFAULT_VALIDATION[category],
    });
  }
}

function detectCandidates(text: string, options: ScanOptions): Candidate[] {
  const candidates: Candidate[] = [];
  const enabled = new Set(options.enabled ?? ALL_CATEGORIES);

  if (enabled.has("email")) {
    pushMatches(candidates, text, EMAIL_RE, "email", "high", "Email format", validEmail);
    if (/[\u0080-\uFFFF]/.test(text)) {
      pushMatches(candidates, text, UNICODE_EMAIL_RE, "email", "high", "Email format (Unicode local part)", validEmail,
        { detectorId: "regex.email.unicode.v1" });
    }
  }
  if (enabled.has("secret")) {
    for (let i = 0; i < SECRET_RES.length; i++) {
      const re = SECRET_RES[i];
      if (!re) continue;
      pushMatches(
        candidates, text, re, "secret", "high", "Known credential prefix",
        hasCredentialEntropy,
        { detectorId: `regex.secret.prefix.v1.${i + 1}` },
      );
    }
    pushCapturedMatches(
      candidates, text, LABELLED_SECRET_RE, "secret", "high", "Labelled credential value",
      1,
      { detectorId: "regex.secret.labelled.v1", validation: "pattern-only" },
    );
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
    const before = candidates.length;
    pushMatches(candidates, text, IPV4_RE, "ip", "high", "IPv4 address", validIpv4);
    // Reject a valid octet group that is part of a longer dotted sequence.
    candidates.splice(
      before,
      candidates.length - before,
      ...candidates.slice(before).filter((candidate) => {
        const beforeChar = text[candidate.start - 1];
        const afterChar = text[candidate.end];
        const afterDigit = text[candidate.end + 1];
        return !(beforeChar === "." || (afterChar === "." && /\d/.test(afterDigit ?? "")));
      }),
    );
  }
  if (enabled.has("identifier")) {
    pushMatches(
      candidates, text, SSN_RE, "identifier", "high", "US SSN structure (area/group rules)",
      isValidSsn,
      { detectorId: "regex.ssn.v1", validation: "validated" },
    );
    pushCapturedMatches(
      candidates, text, LABELLED_ID_RE, "identifier", "high", "Labelled account identifier",
      1,
      { detectorId: "regex.identifier.labelled.v2", validation: "pattern-only" },
      // Case-insensitive labels used to capture ordinary words like "Invoice date".
      // A labelled identifier must contain at least one digit (INV-05 precision).
      (captured) => /\d/.test(captured),
    );
  }
  if (enabled.has("finance")) {
    pushMatches(candidates, text, FINANCE_RE, "finance", "medium", "Currency amount");
  }
  if (enabled.has("phone")) {
    pushMatches(candidates, text, PHONE_RE, "phone", "medium", "Phone-shaped digit group", validPhone);
  }
  if (enabled.has("name")) {
    const nameMatch = (re: RegExp, confidence: Confidence, reason: string) =>
      pushCapturedMatches(
        candidates, text, re, "name", confidence, reason, 1, undefined, undefined, normalizePersonName,
      );
    nameMatch(TITLE_NAME_RE, "medium", "Personal title cue");
    nameMatch(SALUTATION_NAME_RE, "low", "Salutation cue");
    nameMatch(PARTY_NAME_RE, "low", "Contract party cue");
    nameMatch(SIGNED_NAME_RE, "low", "Signature cue");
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
          detectorId: "policy.custom-terms.v1",
          validation: "pattern-only",
        });
        from = idx + Math.max(1, needle.length);
      }
    }
  }

  const extraDetectors = (options.detectors ?? EXTRA_DETECTORS).filter((detector) => enabled.has(detector.category));
  for (const hit of runExtraDetectors(text, extraDetectors)) {
    candidates.push({
      start: hit.start,
      end: hit.end,
      category: hit.category,
      confidence: hit.confidence,
      reason: hit.reason,
      priority: PRIORITY[hit.category],
      source: "rule",
      detectorId: hit.detectorId,
      validation: "pattern-only",
    });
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
  const normalized = normalizeNfc(text);
  const candidates = detectCandidates(normalized.text, options).map((candidate) => ({
    ...candidate,
    ...mapSpanBack(normalized, candidate),
  }));

  // Prefer higher-confidence detectors, then longer spans, then earlier spans.
  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const lengthDiff = b.end - b.start - (a.end - a.start);
    if (lengthDiff !== 0) return lengthDiff;
    return a.start - b.start;
  });

  // Occupancy bitmap keeps overlap resolution linear in the document size even
  // when a detector produces tens of thousands of candidates (the old nested
  // `some(overlaps)` scan was quadratic and blew the performance budget).
  const occupied = new Uint8Array(normalized.text.length + 1);
  const accepted: Candidate[] = [];
  for (const candidate of candidates) {
    let free = true;
    for (let i = candidate.start; i < candidate.end && free; i++) {
      if (occupied[i] === 1) free = false;
    }
    if (!free) continue;
    for (let i = candidate.start; i < candidate.end; i++) occupied[i] = 1;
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
    detectorId: c.detectorId,
    validation: c.validation,
    detectedAt: options.now ?? Date.now(),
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
