// src/inference/adapter.ts
// The only module that executes Firebase AI Logic calls.
// Routing policy lives in router.ts; approval gating lives in gateway.ts.

import type { InferenceModeId, InferenceSource, Mode } from "@/src/domain/types";
import { createModel, initializeOnDevice } from "@/src/inference/modes";
import { readObservedSource } from "@/src/inference/observed";
import { toErrorCode } from "@/src/inference/errors";
import { getConfig, DEFAULT_CLOUD_MODEL_LABEL } from "@/src/inference/config";
import { withTimeout } from "@/src/inference/timeout";
import { getFirebaseApp, initAppCheck } from "@/src/inference/firebaseClient";

export interface InferenceResult {
  text: string;
  observedMode: Mode;
  durationMs: number;
}

export interface InferenceOutcome {
  text: string;
  observedSource: InferenceSource;
  latencyMs: number;
}

export interface ExecuteInferenceOptions {
  mode: InferenceModeId;
  prompt: string;
  systemInstruction?: string;
  onDeviceProgress?: (fraction: number) => void;
  timeoutMs?: number;
}

export interface ExecuteInferenceResult extends InferenceOutcome {
  /** Legacy display value kept for the Playground. */
  inferenceSource: Mode;
}

function toMode(source: InferenceSource): Mode {
  return source === "ON_DEVICE" ? "local" : source === "IN_CLOUD" ? "cloud" : "unknown";
}

function defaultTimeoutMs(mode: InferenceModeId): number {
  const cfg = getConfig();
  switch (mode) {
    case "only_on_device": return cfg.localSuggestTimeoutMs;
    case "only_in_cloud": return cfg.cloudTimeoutMs;
    default: return cfg.playgroundTimeoutMs;
  }
}

/**
 * Execute one prompt through Firebase AI Logic in an explicit mode and verify the
 * SDK-reported source. Local-only and cloud-only modes never silently fall back.
 */
export async function executeInference(options: ExecuteInferenceOptions): Promise<ExecuteInferenceResult> {
  const { mode, systemInstruction, onDeviceProgress } = options;
  // Defense in depth: even a caller that skips the router cannot defeat the kill switch.
  if (getConfig().killCloudRuns && mode !== "only_on_device") throw new Error("cloud_killed");
  if (!getFirebaseApp()) throw new Error("not-configured");
  // App Check protects cloud calls only. Requiring a token for ONLY_ON_DEVICE
  // would make a local-only run fail closed on machines with no token — wrong.
  if (mode !== "only_on_device") initAppCheck();

  // When no cloud model id is configured, the SDK uses its default and cannot
  // carry a systemInstruction in inCloudParams, so include it as prompt guidance.
  const effectivePrompt = !getConfig().cloudModel && systemInstruction
    ? `${systemInstruction}\n\n${options.prompt}`
    : options.prompt;

  const model = createModel({ mode, systemInstruction });
  if (mode === "only_on_device" || mode === "prefer_on_device") {
    await initializeOnDevice(model, onDeviceProgress);
  }

  const start = performance.now();
  const controller = new AbortController();
  const effectiveTimeout = options.timeoutMs ?? defaultTimeoutMs(mode);
  const result = await withTimeout(
    model.generateContent(effectivePrompt),
    effectiveTimeout,
    undefined,
    controller,
  );
  const latencyMs = Math.round(performance.now() - start);
  const observedSource = readObservedSource(result);

  if (mode === "only_on_device" && observedSource !== "ON_DEVICE") {
    throw new Error("unverified_source");
  }
  if (mode === "only_in_cloud" && observedSource !== "IN_CLOUD") {
    throw new Error("unverified_source");
  }
  if (observedSource === "UNKNOWN") {
    throw new Error("unverified_source");
  }

  const text = result.response.text();
  return { text, observedSource, latencyMs, inferenceSource: toMode(observedSource) };
}

/** Local-only helper used by scan assist and the Playground. Never falls back to cloud. */
export async function runLocalOnly(prompt: string): Promise<InferenceResult> {
  const result = await executeInference({ mode: "only_on_device", prompt });
  return { text: result.text, observedMode: result.inferenceSource, durationMs: result.latencyMs };
}

/** Approved cloud analysis. Requires an approval verified by the gateway. */
export async function runApprovedCloud(prompt: string, systemInstruction?: string): Promise<ExecuteInferenceResult> {
  return executeInference({ mode: "only_in_cloud", prompt, systemInstruction });
}

/** Backwards-compatible alias for older callers. Now maps to ONLY_IN_CLOUD. */
export async function runApprovedHybrid(prompt: string): Promise<InferenceResult> {
  const result = await runApprovedCloud(prompt);
  return { text: result.text, observedMode: result.inferenceSource, durationMs: result.latencyMs };
}

export function configuredCloudModelLabel(): string {
  return getConfig().cloudModel || DEFAULT_CLOUD_MODEL_LABEL;
}

export function adapterErrorCode(error: unknown): string {
  return toErrorCode(error);
}
