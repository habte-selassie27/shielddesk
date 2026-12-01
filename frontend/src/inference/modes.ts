// src/inference/modes.ts
// VERIFIED against Firebase AI Logic Web SDK v13.4.0:
//   getGenerativeModel(ai, { mode: InferenceMode.X, inCloudParams: { model, systemInstruction } })
//   result.response.inferenceSource -> "ON_DEVICE" | "IN_CLOUD"

import { getAI, getGenerativeModel, InferenceMode, GoogleAIBackend } from "firebase/ai";
import type { GenerativeModel } from "firebase/ai";
import { getFirebaseApp } from "@/src/inference/firebaseClient";
import { getConfig } from "@/src/inference/config";
import type { InferenceModeId } from "@/src/domain/types";

const SDK_MODE: Record<InferenceModeId, InferenceMode> = {
  only_on_device: InferenceMode.ONLY_ON_DEVICE,
  prefer_on_device: InferenceMode.PREFER_ON_DEVICE,
  prefer_in_cloud: InferenceMode.PREFER_IN_CLOUD,
  only_in_cloud: InferenceMode.ONLY_IN_CLOUD,
};

export function sdkMode(mode: InferenceModeId): InferenceMode {
  return SDK_MODE[mode];
}

export interface ModelOptions {
  mode: InferenceModeId;
  systemInstruction?: string;
}

/**
 * Create a real Firebase AI Logic model in the requested hybrid mode.
 * The cloud model id comes from config (env / Remote Config); when unset the
 * SDK default is used, so no model name is hard-coded in feature code (INV-25).
 */
export function createModel({ mode, systemInstruction }: ModelOptions): GenerativeModel {
  const app = getFirebaseApp();
  if (!app) throw new Error("not-configured");
  // `useLimitedUseAppCheckTokens` is REQUIRED, not an optimisation: this project
  // enforces App Check replay protection for Firebase AI Logic, so the proxy
  // rejects cached session tokens with `401 Firebase App Check token is invalid`
  // and only accepts a freshly minted, single-use token per request. The SDK
  // mints one through `AppCheck.getLimitedUseToken()` when this flag is set.
  // The value must never change between `getAI()` calls for the same app and
  // backend, or the SDK throws ALREADY_INITIALIZED (see the option's JSDoc).
  const ai = getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: true });
  const { cloudModel } = getConfig();
  // Only set inCloudParams when a model id is configured; ModelParams requires `model`.
  // When unset, the SDK default is used and systemInstruction is sent with the prompt.
  const inCloudParams = cloudModel
    ? { model: cloudModel, ...(systemInstruction ? { systemInstruction } : {}) }
    : undefined;
  return getGenerativeModel(ai, {
    mode: SDK_MODE[mode],
    ...(inCloudParams ? { inCloudParams } : {}),
  });
}

let deviceInitialization: Promise<void> | null = null;

/** Test-only: forget the in-flight initialization after capability changes. */
export function resetDeviceInit(): void {
  deviceInitialization = null;
}

/**
 * True once device initialization has been started — in flight or complete.
 *
 * The SDK's user-gesture requirement belongs to `initializeDeviceModel`, and
 * only while that call still has to run (see the remarks on
 * `GenerativeModel.initializeDeviceModel` in `@firebase/ai`): a later
 * `generateContent` on an already-initialized model needs no gesture. Callers
 * gate on this so a sequential multi-mode run is not sunk by an earlier slow
 * mode burning Chrome's ~5 s transient activation.
 */
export function isDeviceInitialized(): boolean {
  return deviceInitialization !== null;
}

/**
 * Must run after a user gesture, before prompts, for on-device modes.
 * Concurrent and repeated calls share one initialization; a failed attempt is
 * forgotten so the next user action can retry.
 */
export async function initializeOnDevice(
  model: GenerativeModel,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  if (typeof model.initializeDeviceModel !== "function") return;
  if (deviceInitialization) return deviceInitialization;
  deviceInitialization = (async () => {
    if (onProgress) {
      await model.initializeDeviceModel((fraction: number) => onProgress(fraction));
    } else {
      await model.initializeDeviceModel();
    }
  })();
  try {
    await deviceInitialization;
  } catch (error) {
    deviceInitialization = null;
    throw error;
  }
}
