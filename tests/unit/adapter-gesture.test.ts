import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Regression for: "Compare all four modes" failed on the second mode with
// `user_gesture_required`. This suite runs the REAL `modes.ts` so the
// `deviceInitialization` memoization is what is actually under test — only the
// Firebase SDK boundary is faked.

const fake = vi.hoisted(() => ({
  generateContent: vi.fn(async () => ({ response: { text: () => "ok" } })),
  initializeDeviceModel: vi.fn(async () => undefined),
}));

vi.mock("firebase/ai", () => ({
  getAI: vi.fn(() => ({})),
  getGenerativeModel: vi.fn(() => ({
    generateContent: fake.generateContent,
    initializeDeviceModel: fake.initializeDeviceModel,
  })),
  InferenceMode: {
    ONLY_ON_DEVICE: "only_on_device",
    PREFER_ON_DEVICE: "prefer_on_device",
    PREFER_IN_CLOUD: "prefer_in_cloud",
    ONLY_IN_CLOUD: "only_in_cloud",
  },
  GoogleAIBackend: vi.fn(),
}));
vi.mock("@/src/inference/firebaseClient", () => ({
  getFirebaseApp: vi.fn(() => ({})),
  initAppCheck: vi.fn(),
  probeAppCheckStatus: vi.fn(async () => "token_ok"),
}));
vi.mock("@/src/inference/config", () => ({
  DEFAULT_CLOUD_MODEL_LABEL: "sdk-default",
  getConfig: () => ({
    killCloudRuns: false,
    localSuggestTimeoutMs: 5_000,
    cloudTimeoutMs: 5_000,
    playgroundTimeoutMs: 5_000,
    cloudModel: "",
    maxLocalChars: 8_000,
  }),
}));
vi.mock("@/src/inference/observed", () => ({ readObservedSource: vi.fn(() => "ON_DEVICE") }));

import { executeInference } from "@/src/inference/adapter";
import { isDeviceInitialized, resetDeviceInit } from "@/src/inference/modes";

const nav = navigator as Navigator & { userActivation?: { isActive: boolean } };
const originalActivation = nav.userActivation;
const setActivation = (isActive: boolean): void => {
  nav.userActivation = { isActive };
};

describe("on-device gesture requirement is scoped to pending initialization", () => {
  beforeEach(() => {
    fake.generateContent.mockClear();
    fake.initializeDeviceModel.mockClear();
    resetDeviceInit();
    setActivation(true);
  });
  afterEach(() => {
    resetDeviceInit();
    if (originalActivation === undefined) delete nav.userActivation;
    else nav.userActivation = originalActivation;
  });

  it("initializes under the gesture and reports ON_DEVICE", async () => {
    const result = await executeInference({ mode: "only_on_device", prompt: "Hello" });
    expect(result.observedSource).toBe("ON_DEVICE");
    expect(fake.initializeDeviceModel).toHaveBeenCalledTimes(1);
    expect(isDeviceInitialized()).toBe(true);
  });

  it("does NOT re-demand a gesture once initialization is memoized", async () => {
    await executeInference({ mode: "only_on_device", prompt: "Hello" });
    expect(isDeviceInitialized()).toBe(true);

    // Chrome's transient activation has expired by now — this is exactly what
    // happens on mode 2 of a sequential "Compare all four modes" run.
    setActivation(false);

    await expect(executeInference({ mode: "only_on_device", prompt: "Hello" })).resolves.toMatchObject({
      observedSource: "ON_DEVICE",
    });
    // No second SDK initialization: generateContent ran on the memoized model.
    expect(fake.initializeDeviceModel).toHaveBeenCalledTimes(1);
    expect(fake.generateContent).toHaveBeenCalledTimes(2);
  });

  it("still fails closed when initialization has NOT run and the gesture is gone", async () => {
    setActivation(false);
    await expect(executeInference({ mode: "only_on_device", prompt: "Hello" })).rejects.toThrow(
      "user_gesture_required",
    );
    expect(fake.initializeDeviceModel).not.toHaveBeenCalled();
    expect(fake.generateContent).not.toHaveBeenCalled();
    expect(isDeviceInitialized()).toBe(false);
  });

  it("fails closed again after initialization is forgotten", async () => {
    await executeInference({ mode: "only_on_device", prompt: "Hello" });
    resetDeviceInit();
    setActivation(false);
    await expect(executeInference({ mode: "only_on_device", prompt: "Hello" })).rejects.toThrow(
      "user_gesture_required",
    );
  });

  it("applies the same rule to prefer_on_device", async () => {
    await executeInference({ mode: "prefer_on_device", prompt: "Hello" });
    setActivation(false);
    await expect(executeInference({ mode: "prefer_on_device", prompt: "Hello" })).resolves.toMatchObject({
      observedSource: "ON_DEVICE",
    });
  });
});
