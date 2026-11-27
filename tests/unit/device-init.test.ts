import { describe, it, expect, vi } from "vitest";

vi.mock("firebase/ai", () => ({
  getAI: vi.fn(() => ({})),
  getGenerativeModel: vi.fn(() => ({})),
  InferenceMode: {
    ONLY_ON_DEVICE: "only_on_device", PREFER_ON_DEVICE: "prefer_on_device",
    PREFER_IN_CLOUD: "prefer_in_cloud", ONLY_IN_CLOUD: "only_in_cloud",
  },
  GoogleAIBackend: vi.fn(),
}));
vi.mock("@/src/inference/firebaseClient", () => ({ getFirebaseApp: vi.fn(() => ({})) }));
vi.mock("@/src/inference/config", () => ({ getConfig: () => ({ cloudModel: "" }) }));

import { initializeOnDevice, isDeviceInitialized, resetDeviceInit } from "@/src/inference/modes";
import type { GenerativeModel } from "firebase/ai";

function fakeModel(impl: () => Promise<void>) {
  return { initializeDeviceModel: vi.fn(impl) } as unknown as GenerativeModel;
}

describe("device model initialization", () => {
  it("deduplicates concurrent and sequential initialization calls", async () => {
    resetDeviceInit();
    const model = fakeModel(async () => undefined);
    await Promise.all([initializeOnDevice(model), initializeOnDevice(model)]);
    await initializeOnDevice(model);
    expect(model.initializeDeviceModel).toHaveBeenCalledTimes(1);
  });

  it("allows a retry after a failed initialization", async () => {
    resetDeviceInit();
    const failing = fakeModel(async () => { throw new Error("download failed"); });
    await expect(initializeOnDevice(failing)).rejects.toThrow("download failed");
    const retry = fakeModel(async () => undefined);
    await initializeOnDevice(retry);
    expect(retry.initializeDeviceModel).toHaveBeenCalledTimes(1);
  });

  // A failed initialization must read as "not initialized" so the adapter keeps
  // demanding a user gesture for the retry — memoizing a rejected attempt would
  // silently drop the gesture requirement.
  it("reports memoization state, and clears it after a failed attempt", async () => {
    resetDeviceInit();
    expect(isDeviceInitialized()).toBe(false);

    const model = fakeModel(async () => undefined);
    await initializeOnDevice(model);
    expect(isDeviceInitialized()).toBe(true);

    resetDeviceInit();
    expect(isDeviceInitialized()).toBe(false);

    const failing = fakeModel(async () => { throw new Error("download failed"); });
    await expect(initializeOnDevice(failing)).rejects.toThrow("download failed");
    expect(isDeviceInitialized()).toBe(false);
  });
});
