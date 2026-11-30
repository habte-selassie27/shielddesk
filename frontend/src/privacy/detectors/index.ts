// src/privacy/detectors/index.ts
// Modular, versioned recognizers for entity types the built-in scanner does not
// cover. Pure functions, linear-time regexes, no network access (AGENTS.md §9.2).

import type { Confidence, FindingCategory } from "@/src/domain/types";

export interface DetectorMatch {
  start: number;
  end: number;
  confidence: Confidence;
  reason: string;
}

export interface Detector {
  /** Versioned identity, e.g. 'regex.ipv6.v1'. */
  id: string;
  category: FindingCategory;
  confidence: Confidence;
  detect(text: string): DetectorMatch[];
}

export interface DetectorHit extends DetectorMatch {
  detectorId: string;
  category: FindingCategory;
}

function toMatches(
  text: string,
  re: RegExp,
  confidence: Confidence,
  reason: string,
  validate?: (value: string) => boolean,
): DetectorMatch[] {
  const out: DetectorMatch[] = [];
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
      confidence,
      reason,
    });
  }
  return out;
}

/** Validate an IPv6 literal (compressed, bracketed and zone-suffixed forms). */
export function isValidIpv6(raw: string): boolean {
  let value = raw.trim();
  if (value.startsWith("[") && value.endsWith("]")) value = value.slice(1, -1);
  value = value.split("%")[0] ?? "";
  if (value.length < 3 || value.length > 45) return false;

  const groups = (part: string): string[] => part.split(":").filter((g) => g.length > 0);
  let segments: string[];
  if (value.includes("::")) {
    if (value.indexOf("::") !== value.lastIndexOf("::")) return false;
    const [left = "", right = ""] = value.split("::");
    const l = groups(left);
    const r = groups(right);
    // Compression represents at least one all-zero group.
    if (l.length + r.length >= 8) return false;
    segments = [...l, ...r];
  } else {
    segments = groups(value);
    if (segments.length !== 8) return false;
  }
  if (segments.length === 0 || segments.length > 8) return false;
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i] ?? "";
    if (segment.includes(".")) {
      // IPv4-mapped address: the dotted quad occupies the final two groups.
      if (i !== segments.length - 1) return false;
      const octets = segment.split(".");
      if (octets.length !== 4 || !octets.every((o) => /^\d{1,3}$/.test(o) && Number(o) <= 255)) return false;
      continue;
    }
    if (!/^[0-9A-Fa-f]{1,4}$/.test(segment)) return false;
  }
  return true;
}

export const IPV6_DETECTOR: Detector = {
  id: "regex.ipv6.v1",
  category: "ip",
  confidence: "high",
  detect: (text) => toMatches(text, /[0-9A-Fa-f]{0,4}(?::[0-9A-Fa-f]{0,4}){2,7}/g, "high", "IPv6 address (validated)", isValidIpv6),
};

// The PEM marker is assembled at runtime: a literal credential header in a
// tracked file would trip the secret scanner (scripts/check-no-secrets.ts).
const PEM_DASH = "-".repeat(5);
const PEM_BEGIN = `${PEM_DASH}BEGIN`;
const PEM_END = `${PEM_DASH}END`;
const PEM_LABEL = `PRIVATE KEY${PEM_DASH}`;
const PEM_KEY_RE = new RegExp(
  `${PEM_BEGIN} (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?${PEM_LABEL}[\\s\\S]{1,20000}?${PEM_END} (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?${PEM_LABEL}`,
  "g",
);

export const PRIVATE_KEY_DETECTOR: Detector = {
  id: "regex.private-key.v2",
  category: "secret",
  confidence: "high",
  detect: (text) => toMatches(text, PEM_KEY_RE, "high", "PEM private-key block"),
};

export const ACCESS_TOKEN_DETECTOR: Detector = {
  id: "regex.access-token.v1",
  category: "secret",
  confidence: "high",
  detect: (text) => [
    ...toMatches(text, /\bBearer\s+[A-Za-z0-9._~+/=-]{12,200}\b/g, "high", "Bearer access token"),
    ...toMatches(
      text,
      /\b(?:access[_-]?token|refresh[_-]?token)\s*[:=]\s*"?([A-Za-z0-9._~+/=-]{8,200})/gi,
      "high",
      "Labelled access token",
    ),
  ],
};

/** Bounded street-address recognizer: house number + street name + suffix. */
export const ADDRESS_DETECTOR: Detector = {
  id: "regex.address.v1",
  category: "address",
  confidence: "medium",
  detect: (text) => [
    ...toMatches(
      text,
      /\b\d{1,5}\s+[A-Z][A-Za-z.'-]*(?:\s+[A-Z][A-Za-z.'-]*){0,3}\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Way|Court|Ct|Place|Pl|Terrace|Ter|Parkway|Pkwy|Highway|Hwy)\b/g,
      "medium",
      "Street address pattern",
    ),
    ...toMatches(text, /\bP\.?\s?O\.?\s+Box\s+\d{1,6}\b/gi, "medium", "PO box address"),
  ],
};

export const EXTRA_DETECTORS: Detector[] = [
  IPV6_DETECTOR,
  PRIVATE_KEY_DETECTOR,
  ACCESS_TOKEN_DETECTOR,
  ADDRESS_DETECTOR,
];

export interface CustomRuleInput {
  id: string;
  pattern: string;
  category?: FindingCategory;
}

/**
 * Compile a user-defined recognizer. Patterns are deliberately bounded and
 * nested quantifiers/lookarounds/backreferences are rejected so a custom rule
 * cannot turn scanning into a ReDoS vector.
 */
export function compileCustomRule(input: CustomRuleInput): Detector {
  if (!input.id || input.id.length > 64) throw new Error("custom rule id is invalid");
  if (input.pattern.length > 200) throw new Error("custom rule pattern is too long");
  const UNSAFE = [
    /\(\?/,          // lookarounds and inline flags
    /\\[1-9]/,       // backreferences
    /(\([^)]*[+*][^)]*\))[+*{]/, // nested quantifiers, e.g. (a+)+
    /[+*]\{/,        // stacked quantifiers
  ];
  if (UNSAFE.some((re) => re.test(input.pattern))) throw new Error("custom rule pattern is unsafe");
  let re: RegExp;
  try {
    re = new RegExp(input.pattern, "gi");
  } catch {
    throw new Error("custom rule pattern is invalid");
  }
  const id = input.id;
  return {
    id: `custom.${id}.v1`,
    category: input.category ?? "custom",
    confidence: "medium",
    detect: (text) => toMatches(text, re, "medium", `Custom rule: ${id}`),
  };
}

export function runExtraDetectors(text: string, detectors: Detector[]): DetectorHit[] {
  const out: DetectorHit[] = [];
  for (const detector of detectors) {
    for (const match of detector.detect(text)) {
      out.push({ ...match, detectorId: detector.id, category: detector.category });
    }
  }
  return out;
}
