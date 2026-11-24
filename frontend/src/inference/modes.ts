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
  const ai = getAI(app, { backend: new GoogleAIBackend() });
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

/** Must run after a user gesture, before prompts, for on-device modes. */
export async function initializeOnDevice(
  model: GenerativeModel,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  if (typeof model.initializeDeviceModel !== "function") return;
  if (onProgress) {
    await model.initializeDeviceModel((fraction: number) => onProgress(fraction));
  } else {
    await model.initializeDeviceModel();
  }
}
