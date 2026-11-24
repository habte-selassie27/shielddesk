// src/privacy/policy.ts
import type { FindingCategory, PrivacyPolicyConfig } from "@/src/domain/types";
import { RULE_CATEGORIES } from "@/src/privacy/categories";

type Preset = Omit<PrivacyPolicyConfig, "updatedAt">;

const BASE_CATEGORIES: FindingCategory[] = [...RULE_CATEGORIES, "address", "medical"];

export const POLICY_PRESETS: Record<string, Preset> = {
  balanced: {
    id: "balanced",
    name: "Balanced",
    description: "Default protection for general business documents. Cloud analysis requires explicit approval.",
    enabledCategories: BASE_CATEGORIES,
    mandatoryCategories: ["email", "phone", "iban", "card", "secret", "identifier"],
    customTerms: [],
    allowCloud: true,
  },
  banking: {
    id: "banking",
    name: "Banking & finance",
    description: "Financial identifiers, account numbers and amounts must be removed before any cloud request.",
    enabledCategories: BASE_CATEGORIES,
    mandatoryCategories: ["email", "phone", "iban", "card", "secret", "identifier", "finance", "name"],
    customTerms: ["confidential", "internal only", "acme holdings"],
    allowCloud: true,
  },
  healthcare: {
    id: "healthcare",
    name: "Healthcare",
    description: "Maximum protection. Cloud transmission is disabled; only local inference and deterministic tools run.",
    enabledCategories: BASE_CATEGORIES,
    mandatoryCategories: ["email", "phone", "card", "secret", "identifier", "name", "medical", "address"],
    customTerms: ["patient", "diagnosis", "prescription"],
    allowCloud: false,
  },
  legal: {
    id: "legal",
    name: "Legal",
    description: "Parties, contact details and matter identifiers require redaction before cloud review.",
    enabledCategories: BASE_CATEGORIES,
    mandatoryCategories: ["email", "phone", "identifier", "name", "secret"],
    customTerms: ["privileged", "attorney-client", "settlement"],
    allowCloud: true,
  },
  software: {
    id: "software",
    name: "Software development",
    description: "Credentials and tokens are always mandatory. Designed for code reviews and incident notes.",
    enabledCategories: BASE_CATEGORIES,
    mandatoryCategories: ["secret", "email", "ip", "identifier"],
    customTerms: ["internal hostname", "service account"],
    allowCloud: true,
  },
  custom: {
    id: "custom",
    name: "Custom",
    description: "Start from a permissive baseline and choose exactly which categories are enforced.",
    enabledCategories: BASE_CATEGORIES,
    mandatoryCategories: ["secret", "card"],
    customTerms: [],
    allowCloud: true,
  },
};

export function defaultPolicy(): PrivacyPolicyConfig {
  return { ...POLICY_PRESETS.balanced, enabledCategories: [...POLICY_PRESETS.balanced.enabledCategories], mandatoryCategories: [...POLICY_PRESETS.balanced.mandatoryCategories], customTerms: [], updatedAt: Date.now() };
}

export function policyFromPreset(id: string): PrivacyPolicyConfig {
  const preset = POLICY_PRESETS[id] ?? POLICY_PRESETS.balanced;
  return {
    ...preset,
    enabledCategories: [...preset.enabledCategories],
    mandatoryCategories: [...preset.mandatoryCategories],
    customTerms: [...preset.customTerms],
    updatedAt: Date.now(),
  };
}

export interface CloudGateInput {
  policy: PrivacyPolicyConfig;
  /** All findings from the current revision. */
  findings: Array<{ category: FindingCategory; accepted: boolean }>;
  /** Findings that remain in the sanitized text after redaction. */
  residual: Array<{ category: FindingCategory }>;
}

export interface CloudGateResult {
  allowed: boolean;
  reasons: string[];
}

/**
 * Fail-closed gate for cloud-capable execution. Mandatory categories must be
 * accepted and must not survive in the sanitized payload.
 */
export function evaluateCloudGate({ policy, findings, residual }: CloudGateInput): CloudGateResult {
  const reasons: string[] = [];
  if (!policy.allowCloud) {
    reasons.push("The active policy disables cloud transmission.");
  }
  const mandatory = new Set(policy.mandatoryCategories);
  const rejectedMandatory = findings.filter((f) => mandatory.has(f.category) && f.accepted === false);
  if (rejectedMandatory.length > 0) {
    const names = Array.from(new Set(rejectedMandatory.map((f) => f.category))).join(", ");
    reasons.push(`Mandatory categories were not redacted: ${names}.`);
  }
  const remaining = residual.filter((f) => mandatory.has(f.category));
  if (remaining.length > 0) {
    const names = Array.from(new Set(remaining.map((f) => f.category))).join(", ");
    reasons.push(`Sanitized text still contains mandatory entities: ${names}.`);
  }
  return { allowed: reasons.length === 0, reasons };
}
