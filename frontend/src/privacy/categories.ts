// src/privacy/categories.ts
import type { FindingCategory, Severity } from "@/src/domain/types";

/** Severity is assigned by deterministic policy, never by a model. */
export const CATEGORY_SEVERITY: Record<FindingCategory, Severity> = {
  email: "high",
  phone: "high",
  iban: "critical",
  card: "critical",
  ip: "medium",
  secret: "critical",
  identifier: "critical",
  finance: "medium",
  name: "medium",
  address: "medium",
  medical: "high",
  custom: "high",
  manual: "medium",
  model: "low",
};

/** Credentials and financial identifiers cannot be un-redacted without a double-confirm (INV-05). */
export const LOCKED_CATEGORIES: FindingCategory[] = ["secret", "iban", "card", "identifier"];

export function isLockedFinding(category: FindingCategory): boolean {
  return LOCKED_CATEGORIES.includes(category);
}

export interface CategoryMeta {
  id: FindingCategory;
  label: string;
  short: string;
  description: string;
  tone: "teal" | "blue" | "amber" | "red" | "green" | "slate";
}

export const CATEGORY_META: Record<FindingCategory, CategoryMeta> = {
  email: {
    id: "email",
    label: "Email address",
    short: "EMAIL",
    description: "Validated email-shaped strings.",
    tone: "blue",
  },
  phone: {
    id: "phone",
    label: "Phone number",
    short: "PHONE",
    description: "Digit groups (7–15 digits) with phone punctuation.",
    tone: "blue",
  },
  iban: {
    id: "iban",
    label: "IBAN",
    short: "IBAN",
    description: "IBAN-shaped strings that pass the ISO 13616 mod-97 checksum.",
    tone: "amber",
  },
  card: {
    id: "card",
    label: "Payment card",
    short: "CARD",
    description: "13–19 digit numbers that pass the Luhn checksum.",
    tone: "red",
  },
  ip: {
    id: "ip",
    label: "IP address",
    short: "IP",
    description: "IPv4 addresses with valid octets and validated IPv6 literals.",
    tone: "slate",
  },
  secret: {
    id: "secret",
    label: "Credential / API key",
    short: "SECRET",
    description: "Known token prefixes and labelled password, secret or token values.",
    tone: "red",
  },
  identifier: {
    id: "identifier",
    label: "Account identifier",
    short: "ID",
    description: "SSN patterns and labelled account, invoice or policy numbers.",
    tone: "amber",
  },
  finance: {
    id: "finance",
    label: "Financial amount",
    short: "AMOUNT",
    description: "Currency amounts such as €85,000 or USD 12,500.",
    tone: "green",
  },
  name: {
    id: "name",
    label: "Personal name",
    short: "NAME",
    description: "Cue-based name candidates (titles, salutations, contract parties).",
    tone: "teal",
  },
  address: {
    id: "address",
    label: "Physical address",
    short: "ADDRESS",
    description: "Street addresses from a bounded rule, plus local model review or manual selection.",
    tone: "teal",
  },
  medical: {
    id: "medical",
    label: "Medical information",
    short: "MEDICAL",
    description: "Requires local model review or manual selection.",
    tone: "red",
  },
  custom: {
    id: "custom",
    label: "Custom term",
    short: "CUSTOM",
    description: "Terms added in the active privacy policy.",
    tone: "amber",
  },
  manual: {
    id: "manual",
    label: "Manual selection",
    short: "REDACTED",
    description: "Spans selected by a human reviewer.",
    tone: "slate",
  },
  model: {
    id: "model",
    label: "Model-assisted finding",
    short: "MODEL",
    description: "Proposed by on-device Gemini Nano and verified against the document.",
    tone: "teal",
  },
};

export const ALL_CATEGORIES = Object.keys(CATEGORY_META) as FindingCategory[];

export const RULE_CATEGORIES: FindingCategory[] = [
  "email",
  "phone",
  "iban",
  "card",
  "ip",
  "secret",
  "identifier",
  "finance",
  "name",
  "address",
  "custom",
];
