// src/inference/adapter.ts
// The only module that executes Firebase AI Logic calls.
// Routing policy lives in router.ts; approval gating lives in gateway.ts.

import type { InferenceModeId, InferenceSource, Mode } from "@/src/domain/types";
import { createModel, initializeOnDevice, isDeviceInitialized, resetDeviceInit } from "@/src/inference/modes";
import { readObservedSource } from "@/src/inference/observed";
import { toErrorCode } from "@/src/inference/errors";
import { getConfig, DEFAULT_CLOUD_MODEL_LABEL } from "@/src/inference/config";
import { withTimeout } from "@/src/inference/timeout";
import { getFirebaseApp, initAppCheck, probeAppCheckStatus } from "@/src/inference/firebaseClient";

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

const ON_DEVICE_MAX_TOKENS = 9216;
const CHAT_ROLE_RE = /(?:^|\n)\s*(?:user|assistant|system)\s*:/gi;

/**
 * The on-device model is single-turn and has a 9,216-token context window.
 * Validate before any SDK call so an unsupported request is never sent to the
 * cloud as a silent fallback (INV-20). Token count is a documented upper-bound
 * estimate (characters / 4), not an SDK countTokens call (unsupported on device).
 */
export function validateOnDevicePrompt(prompt: string): void {
  if (Math.ceil(prompt.length / 4) > ON_DEVICE_MAX_TOKENS) throw new Error("on_device_context_limit");
  const roles = prompt.match(CHAT_ROLE_RE) ?? [];
  if (new Set(roles.map((role) => role.trim().toLowerCase())).size > 1) {
    throw new Error("on_device_multiturn_unsupported");
  }
}

function hasUserActivation(): boolean {
  if (typeof navigator === "undefined") return true;
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  // Browsers without the API cannot be verified; the SDK itself enforces the
  // gesture requirement. When the API exists and says false, fail closed.
  return !activation || activation.isActive;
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
  if (mode !== "only_on_device") {
    initAppCheck();
    // Fresh token, not the 30-second capability cache: the SDK call must be
    // authorized for THIS dispatch (Phase 3 / App Check enforcement).
    if (await probeAppCheckStatus(true) !== "token_ok") throw new Error("app_check_failed");
  }

  if (mode === "only_on_device" || mode === "prefer_on_device") {
    // The gesture requirement is tied to `initializeDeviceModel`, not to every
    // on-device call. Per the `@firebase/ai` remarks on that method: "If it is
    // called without a user interaction, and it requires a download, this will
    // cause an error." Once `deviceInitialization` is memoized, `generateContent`
    // needs no gesture — so a sequential "Compare all four modes" run must not
    // fail on mode 2 merely because mode 1 spent Chrome's ~5 s transient
    // activation. Fail closed only when initialization still has to run.
    if (!isDeviceInitialized() && !hasUserActivation()) throw new Error("user_gesture_required");
    validateOnDevicePrompt(options.prompt);
  }

  // When no cloud model id is configured, the SDK uses its default and cannot
  // carry a systemInstruction in inCloudParams, so include it as prompt guidance.
  const effectivePrompt = !getConfig().cloudModel && systemInstruction
    ? `${systemInstruction}\n\n${options.prompt}`
    : options.prompt;

  const model = createModel({ mode, systemInstruction });
  if (mode === "only_on_device" || mode === "prefer_on_device") {
    // `initializeDeviceModel` is NOT otherwise bounded: a hung download would
    // stall the app forever (Backend.md 3.8). Bound it here; a timeout means
    // the model is still downloading, which is honest and retryable.
    const initBudgetMs = getConfig().localModelInitTimeoutMs;
    const initController = new AbortController();
    try {
      await withTimeout(initializeOnDevice(model, onDeviceProgress), initBudgetMs, undefined, initController);
    } catch (error) {
      // The SDK call may still be running in the background; forget our memoized
      // promise so the next attempt can retry instead of awaiting a never-settling
      // promise.
      resetDeviceInit();
      if (error instanceof Error && error.message === "timeout") {
        throw new Error("local_model_downloading");
      }
      throw error;
    }
  }

  const start = performance.now();
  const controller = new AbortController();
  const effectiveTimeout = options.timeoutMs ?? defaultTimeoutMs(mode);
  // withTimeout rejects with a bare "timeout" error; tag it with the phase and
  // budget so a hung run is self-diagnosing instead of a generic message.
  // Limits are unchanged — this only makes the failure explainable.
  let result: Awaited<ReturnType<typeof model.generateContent>>;
  try {
    result = await withTimeout(
      model.generateContent(effectivePrompt, { signal: controller.signal, timeout: effectiveTimeout }),
      effectiveTimeout,
      undefined,
      controller,
    );
  } catch (error) {
    if (error instanceof Error && error.message === "timeout") {
      const phase = mode === "only_on_device" || mode === "prefer_on_device" ? "on_device_request" : "cloud_request";
      throw new Error(`timeout during ${phase} after ${effectiveTimeout}ms`);
    }
    throw error;
  }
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
export async function runApprovedCloud(
  prompt: string,
  systemInstruction?: string,
  mode: InferenceModeId = "only_in_cloud",
): Promise<ExecuteInferenceResult> {
  return executeInference({ mode, prompt, systemInstruction });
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
