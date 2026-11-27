import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/src/inference/firebaseClient", () => ({
  getFirebaseApp: vi.fn(() => ({})),
  initAppCheck: vi.fn(),
  probeAppCheckStatus: vi.fn(async () => "token_ok"),
}));
vi.mock("@/src/inference/modes", () => ({
  createModel: vi.fn(() => ({
    generateContent: vi.fn(async () => ({ response: { text: () => "ok" } })),
  })),
  initializeOnDevice: vi.fn(async () => undefined),
  isDeviceInitialized: vi.fn(() => false),
}));
vi.mock("@/src/inference/observed", () => ({ readObservedSource: vi.fn() }));
vi.mock("@/src/inference/config", () => ({
  DEFAULT_CLOUD_MODEL_LABEL: "sdk-default",
  getConfig: () => ({
    killCloudRuns: false,
    localSuggestTimeoutMs: 1000,
    cloudTimeoutMs: 1000,
    playgroundTimeoutMs: 1000,
    cloudModel: "",
  }),
}));

import { executeInference } from "@/src/inference/adapter";
import { initAppCheck } from "@/src/inference/firebaseClient";
import { readObservedSource } from "@/src/inference/observed";

const initSpy = vi.mocked(initAppCheck);
const sourceSpy = vi.mocked(readObservedSource);

describe("adapter: App Check is only required for cloud-capable modes", () => {
  beforeEach(() => {
    initSpy.mockClear();
    sourceSpy.mockReset();
  });

  it("does not require App Check for ONLY_ON_DEVICE", async () => {
    sourceSpy.mockReturnValue("ON_DEVICE");
    const result = await executeInference({ mode: "only_on_device", prompt: "Reply with OK" });
    expect(initSpy).not.toHaveBeenCalled();
    expect(result.observedSource).toBe("ON_DEVICE");
  });

  it("initializes App Check for ONLY_IN_CLOUD", async () => {
    sourceSpy.mockReturnValue("IN_CLOUD");
    const result = await executeInference({ mode: "only_in_cloud", prompt: "Reply with OK" });
    expect(initSpy).toHaveBeenCalledTimes(1);
    expect(result.observedSource).toBe("IN_CLOUD");
  });
});
