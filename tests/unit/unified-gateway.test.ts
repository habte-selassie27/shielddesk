import { describe, it, expect, vi } from "vitest";
import { runInferenceRequest } from "@/src/inference/gateway";
import type {
  AuditEvent,
  CapabilityStatus,
  InferenceModeId,
  InferenceSource,
  PrivacyPolicyConfig,
  Run,
  Sensitivity,
} from "@/src/domain/types";
import type { PrivacyPolicy } from "@/src/features/requestPipeline";
import { applyConfigOverrides, resetConfig } from "@/src/inference/config";
import type { TaskType } from "@/src/domain/types";

const supported: CapabilityStatus = { status: "supported", appCheck: "token_ok" };
const unavailable: CapabilityStatus = { status: "unavailable", appCheck: "token_ok" };

interface ArgsOverrides {
  task?: TaskType;
  mode?: InferenceModeId;
  sensitivity?: Sensitivity;
  policy?: PrivacyPolicy;
  text?: string;
  declaredNonSensitive?: boolean;
  approved?: boolean;
  caps?: CapabilityStatus;
  policyConfig?: PrivacyPolicyConfig;
  findings?: Array<{ category: "email"; accepted: boolean }>;
  source?: InferenceSource;
}

function setup(overrides: ArgsOverrides = {}) {
  const runs: Run[] = [];
  const audit: AuditEvent[] = [];
  const execute = vi.fn(async () => ({
    text: "AI result",
    observedSource: overrides.source ?? (overrides.mode === "only_in_cloud" ? "IN_CLOUD" : "ON_DEVICE"),
    latencyMs: 25,
  }));
  const args = {
    requestId: "req_unified_1",
    mode: overrides.mode ?? "only_on_device",
    task: overrides.task ?? ("summarize" as const),
    text: overrides.text ?? "Contact alice@example.com about the agreement.",
    sensitivity: overrides.sensitivity ?? "raw_sensitive",
    policy: overrides.policy ?? "strict_local",
    declaredNonSensitive: overrides.declaredNonSensitive,
    approved: overrides.approved,
    policyConfig: overrides.policyConfig,
    findings: overrides.findings,
    caps: overrides.caps ?? supported,
    runs: { append: async (r: Run) => { runs.push(r); } },
    audit: { append: async (e: Omit<AuditEvent, "id" | "at"> & { id?: string; at?: number }) => {
      audit.push({ ...e, id: e.id ?? "audit_1", at: e.at ?? 1 });
    } },
    executor: { execute },
  };
  return { args, execute, runs, audit };
}

describe("unified inference gateway (INV-01, 07, 13, 17, 19)", () => {
  it("runs local-only raw text, observes ON_DEVICE, and records a traced run", async () => {
    const { args, execute, runs, audit } = setup();
    const result = await runInferenceRequest(args);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.observedSource).toBe("ON_DEVICE");
      expect(result.value.fallback).toBe(false);
      expect(result.value.requestId).toBe("req_unified_1");
    }
    expect(execute).toHaveBeenCalledTimes(1);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      requestId: "req_unified_1", status: "succeeded", observedSource: "ON_DEVICE",
      requestedMode: "only_on_device", privacyPolicy: "strict_local",
    });
    expect(audit[0].meta?.requestId).toBe("req_unified_1");
  });

  it("uses the local summary budget for local_summary and the scan-assist budget for local_scan_assist", async () => {
    applyConfigOverrides({ localSuggestTimeoutMs: 11111, localSummaryTimeoutMs: 22222 });
    try {
      for (const [task, expected] of [
        ["local_summary", 22222],
        ["local_scan_assist", 11111],
      ] as const) {
        const { args, execute } = setup({ task });
        const result = await runInferenceRequest(args);
        expect(result.ok).toBe(true);
        expect(execute).toHaveBeenCalledWith(
          expect.objectContaining({ mode: "only_on_device", timeoutMs: expected }),
        );
      }
    } finally {
      resetConfig();
    }
  });

  it("blocks a local-only run when the model is unavailable — no executor call (INV-20)", async () => {
    const { args, execute, runs, audit } = setup({ caps: unavailable });
    const result = await runInferenceRequest(args);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("local_model_not_available");
    expect(execute).not.toHaveBeenCalled();
    expect(runs[0]).toMatchObject({ status: "blocked", requestId: "req_unified_1" });
    expect(audit.some((e) => e.type === "blocked-transmission")).toBe(true);
  });

  it("blocks raw sensitive content for any cloud-capable mode (INV-01/24)", async () => {
    for (const mode of ["only_in_cloud", "prefer_on_device", "prefer_in_cloud"] as InferenceModeId[]) {
      const { args, execute } = setup({ mode, sensitivity: "raw_sensitive", policy: "sanitized_hybrid" });
      const result = await runInferenceRequest(args);
      expect(result.ok).toBe(false);
      expect(execute).not.toHaveBeenCalled();
    }
  });

  it("requires an explicit non-confidential declaration before a cloud-capable run", async () => {
    const { args, execute } = setup({
      mode: "prefer_on_device", sensitivity: "non_sensitive", policy: "sanitized_hybrid",
    });
    const result = await runInferenceRequest(args);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("prefer_modes_can_leave_device");
    expect(execute).not.toHaveBeenCalled();
  });

  it("allows a declared non-sensitive prefer run and records observed cloud fallback (INV-07/17)", async () => {
    const { args, runs, audit } = setup({
      mode: "prefer_on_device", sensitivity: "non_sensitive", policy: "sanitized_hybrid",
      declaredNonSensitive: true, source: "IN_CLOUD",
    });
    const result = await runInferenceRequest(args);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.fallback).toBe(true);
    expect(runs[0]).toMatchObject({ fallback: true, observedSource: "IN_CLOUD", requestedMode: "prefer_on_device" });
    expect(audit.some((e) => e.type === "cloud-fallback" && e.meta?.observedSource === "IN_CLOUD")).toBe(true);
    expect(audit.some((e) => e.meta?.requestId === "req_unified_1" && e.meta?.source === "IN_CLOUD")).toBe(true);
  });

  it("records a prefer-in-cloud fallback to device", async () => {
    const { args, runs } = setup({
      mode: "prefer_in_cloud", sensitivity: "non_sensitive", policy: "sanitized_hybrid",
      declaredNonSensitive: true, source: "ON_DEVICE",
    });
    const result = await runInferenceRequest(args);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.fallback).toBe(true);
    expect(runs[0].fallback).toBe(true);
  });

  it("treats UNKNOWN as untrusted and discards the output (INV-08/22)", async () => {
    const { args, runs } = setup({ source: "UNKNOWN" });
    const result = await runInferenceRequest(args);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("unverified_source");
    expect(runs[0]).toMatchObject({ status: "untrusted", observedSource: "UNKNOWN" });
  });

  it("never permits a cloud mode under a strict-local policy (INV-19)", async () => {
    const { args, execute } = setup({
      mode: "only_in_cloud", sensitivity: "sanitized_approved", policy: "strict_local",
      declaredNonSensitive: true,
    });
    const result = await runInferenceRequest(args);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("mode_not_allowed");
    expect(execute).not.toHaveBeenCalled();
  });

  it("enforces mandatory categories from a configured privacy policy", async () => {
    const policyConfig: PrivacyPolicyConfig = {
      id: "custom", name: "Custom", description: "Test", enabledCategories: ["email"],
      mandatoryCategories: ["email"], customTerms: [], allowCloud: true, updatedAt: 1,
    };
    const { args, execute } = setup({
      mode: "only_in_cloud", sensitivity: "sanitized_approved", policy: "manual_approval",
      declaredNonSensitive: true, approved: true, policyConfig, findings: [{ category: "email", accepted: false }],
    });
    const result = await runInferenceRequest(args);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("policy_gate_failed");
    expect(execute).not.toHaveBeenCalled();
  });
});
