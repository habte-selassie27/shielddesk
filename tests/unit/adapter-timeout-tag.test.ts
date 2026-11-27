import { describe, it, expect, vi, beforeEach } from "vitest";

// Proves that a hung SDK call is reported with a phase + budget instead of a
// bare "timeout", so a failed Playground row is self-diagnosing.

const generateContent = vi.fn();
vi.mock("@/src/inference/firebaseClient", () => ({
  getFirebaseApp: vi.fn(() => ({})),
  initAppCheck: vi.fn(),
  probeAppCheckStatus: vi.fn(async () => "token_ok"),
}));
vi.mock("@/src/inference/modes", () => ({
  createModel: vi.fn(() => ({ generateContent })),
  initializeOnDevice: vi.fn(async () => undefined),
  isDeviceInitialized: vi.fn(() => true), // skip the gesture gate
}));
vi.mock("@/src/inference/observed", () => ({ readObservedSource: vi.fn(() => "ON_DEVICE") }));
vi.mock("@/src/inference/config", () => ({
  DEFAULT_CLOUD_MODEL_LABEL: "sdk-default",
  getConfig: () => ({
    killCloudRuns: false,
    localSuggestTimeoutMs: 40,
    cloudTimeoutMs: 40,
    playgroundTimeoutMs: 40,
    cloudModel: "",
    maxLocalChars: 8_000,
  }),
}));

import { executeInference } from "@/src/inference/adapter";
import { toErrorCode } from "@/src/inference/errors";

describe("adapter tags timed-out SDK calls with phase + budget", () => {
  beforeEach(() => {
    generateContent.mockReset();
    generateContent.mockImplementation(() => new Promise(() => undefined));
  });

  it("tags an on-device hang", async () => {
    const error = await executeInference({ mode: "only_on_device", prompt: "Hello", timeoutMs: 40 }).catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("timeout during on_device_request after 40ms");
    expect(toErrorCode(error)).toBe("timeout");
  });

  it("tags a cloud hang", async () => {
    const error = await executeInference({ mode: "only_in_cloud", prompt: "Hello", timeoutMs: 40 }).catch((e) => e);
    expect((error as Error).message).toBe("timeout during cloud_request after 40ms");
    expect(toErrorCode(error)).toBe("timeout");
  });
});
