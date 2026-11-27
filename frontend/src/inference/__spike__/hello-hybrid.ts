// src/inference/__spike__/hello-hybrid.ts
// VERIFICATION HARNESS (Part 10.2 A–F). Not a product feature.
// Uses a fixed, non-sensitive prompt and real Firebase AI Logic calls.
// No user document text is read, logged or sent by this module.

import type { CapabilityStatus, InferenceModeId, InferenceSource } from "@/src/domain/types";
import { executeInference } from "@/src/inference/adapter";
import { probeCapability } from "@/src/inference/capability";
import {
  getAppCheckPlan, getAppCheckTokenClaims, readFirebaseConfig, probeAppCheckStatus,
} from "@/src/inference/firebaseClient";
import { getConfig } from "@/src/inference/config";
import { toErrorCode } from "@/src/inference/errors";

export const SPIKE_PROMPT = "Reply with the word OK. Do not add anything else.";
export const SPIKE_SYSTEM = "You are running a connectivity check. Reply only with OK.";

export interface SpikeEnvironment {
  configPresent: boolean;
  firebaseSdkVersion: string;
  appCheck: "token_ok" | "token_failed" | "unknown";
  capability: CapabilityStatus;
  rawAvailability: string;
  online: boolean;
  cloudModelConfigured: boolean;
  /** Diagnostic: which App Check credential the SDK is actually using. */
  appCheckProvider: string;
  /** Diagnostic: decoded claims of the locally minted token (never the token). */
  appCheckClaims: Record<string, unknown> | null;
}

export interface SpikeStepResult {
  step: "B" | "C" | "D" | "E";
  mode: InferenceModeId;
  label: string;
  ok: boolean;
  observed?: InferenceSource;
  latencyMs?: number;
  errorCode?: string;
  detail: string;
}

interface AvailabilityProvider {
  availability?: () => Promise<string>;
}

/** F: raw Chrome Prompt API availability, reported verbatim. */
export async function rawLocalAvailability(): Promise<string> {
  if (typeof self === "undefined") return "no-browser";
  const lm = (self as SelfWithLanguageModel).LanguageModel;
  if (!lm?.availability) return "api-not-exposed";
  try {
    return await lm.availability();
  } catch {
    return "probe-failed";
  }
}

interface SelfWithLanguageModel {
  LanguageModel?: AvailabilityProvider;
}

/** A: initialization/probe without sending any data. */
export async function checkSpikeEnvironment(): Promise<SpikeEnvironment> {
  const [appCheck, capability, availability, claims] = await Promise.all([
    probeAppCheckStatus(),
    probeCapability(),
    rawLocalAvailability(),
    getAppCheckTokenClaims(),
  ]);
  return {
    configPresent: readFirebaseConfig() !== null,
    firebaseSdkVersion: typeof __FIREBASE_SDK_VERSION__ === "string" ? __FIREBASE_SDK_VERSION__ : "unknown",
    appCheck,
    capability,
    rawAvailability: availability,
    online: typeof navigator === "undefined" ? false : navigator.onLine,
    cloudModelConfigured: Boolean(getConfig().cloudModel),
    appCheckProvider: getAppCheckPlan().provider,
    appCheckClaims: claims,
  };
}

const STEPS: Array<{ step: SpikeStepResult["step"]; mode: InferenceModeId; label: string }> = [
  { step: "B", mode: "only_in_cloud", label: "ONLY_IN_CLOUD" },
  { step: "C", mode: "only_on_device", label: "ONLY_ON_DEVICE" },
  { step: "D", mode: "prefer_on_device", label: "PREFER_ON_DEVICE" },
  { step: "E", mode: "prefer_in_cloud", label: "PREFER_IN_CLOUD" },
];

/** B–E: one real call per mode. Errors are mapped to taxonomy codes, never echoed. */
export async function runSpikeStep(config: { step: SpikeStepResult["step"]; mode: InferenceModeId; label: string }): Promise<SpikeStepResult> {
  try {
    const result = await executeInference({
      mode: config.mode,
      prompt: SPIKE_PROMPT,
      systemInstruction: SPIKE_SYSTEM,
      timeoutMs: 90_000,
    });
    return {
      step: config.step,
      mode: config.mode,
      label: config.label,
      ok: true,
      observed: result.observedSource,
      latencyMs: result.latencyMs,
      detail:
        result.observedSource === "ON_DEVICE"
          ? "SDK reported ON_DEVICE. Prompt stayed on this device."
          : "SDK reported IN_CLOUD. Only the fixed test prompt was sent.",
    };
  } catch (error) {
    const code = toErrorCode(error);
    return {
      step: config.step,
      mode: config.mode,
      label: config.label,
      ok: false,
      errorCode: code,
      detail: `Blocked or failed: ${code}. No fallback was attempted.`,
    };
  }
}

export async function runAllSpikeSteps(): Promise<SpikeStepResult[]> {
  const results: SpikeStepResult[] = [];
  for (const config of STEPS) {
    results.push(await runSpikeStep(config));
  }
  return results;
}

export function spikeSteps(): Array<{ step: SpikeStepResult["step"]; mode: InferenceModeId; label: string }> {
  return STEPS;
}
