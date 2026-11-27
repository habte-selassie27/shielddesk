import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const generateContent = vi.fn(async () => ({ response: { text: () => "ok" } }));
vi.mock("@/src/inference/firebaseClient", () => ({
  getFirebaseApp: vi.fn(() => ({})),
  initAppCheck: vi.fn(),
  probeAppCheckStatus: vi.fn(async () => "token_ok"),
}));
vi.mock("@/src/inference/modes", () => ({
  createModel: vi.fn(() => ({ generateContent })),
  initializeOnDevice: vi.fn(async () => undefined),
  isDeviceInitialized: vi.fn(() => false),
}));
vi.mock("@/src/inference/observed", () => ({ readObservedSource: vi.fn(() => "IN_CLOUD") }));
vi.mock("@/src/inference/config", () => ({
  DEFAULT_CLOUD_MODEL_LABEL: "sdk-default",
  getConfig: () => ({
    killCloudRuns: false, localSuggestTimeoutMs: 1000, cloudTimeoutMs: 1000,
    playgroundTimeoutMs: 1000, cloudModel: "", maxLocalChars: 8000,
  }),
}));

import { executeInference } from "@/src/inference/adapter";
import { isDeviceInitialized } from "@/src/inference/modes";
import { probeAppCheckStatus } from "@/src/inference/firebaseClient";

const probe = vi.mocked(probeAppCheckStatus);
const originalActivation = (navigator as { userActivation?: unknown }).userActivation;

describe("adapter: hybrid execution guarantees (master prompt §3)", () => {
  beforeEach(() => {
    generateContent.mockClear();
    probe.mockClear();
    probe.mockResolvedValue("token_ok");
    vi.mocked(readObservedSource).mockReturnValue("IN_CLOUD");
    vi.mocked(isDeviceInitialized).mockReturnValue(false);
    delete (navigator as { userActivation?: unknown }).userActivation;
  });
  afterEach(() => {
    if (originalActivation === undefined) delete (navigator as { userActivation?: unknown }).userActivation;
    else (navigator as { userActivation?: unknown }).userActivation = originalActivation;
  });

  it("passes an AbortSignal to the SDK so timeout aborts the real request", async () => {
    await executeInference({ mode: "only_in_cloud", prompt: "Hello" });
    const options = generateContent.mock.calls[0]?.[1] as { signal?: AbortSignal } | undefined;
    expect(options?.signal).toBeInstanceOf(AbortSignal);
  });

  it("re-checks App Check with a fresh token at dispatch", async () => {
    await executeInference({ mode: "only_in_cloud", prompt: "Hello" });
    expect(probe).toHaveBeenCalledWith(true);
    probe.mockResolvedValueOnce("token_failed");
    await expect(executeInference({ mode: "only_in_cloud", prompt: "Hello" })).rejects.toThrow("app_check_failed");
  });

  it("requires a user activation for on-device model initialization", async () => {
    (navigator as { userActivation?: { isActive: boolean } }).userActivation = { isActive: false };
    await expect(executeInference({ mode: "only_on_device", prompt: "Hello" })).rejects.toThrow("user_gesture_required");
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("enforces the 9,216-token on-device context limit", async () => {
    await expect(executeInference({ mode: "only_on_device", prompt: "x".repeat(9217 * 4) })).rejects.toThrow("on_device_context_limit");
  });

  it("rejects serialized multi-turn input for the single-turn on-device model", async () => {
    const prompt = "user: hello\nassistant: hi\nuser: again";
    await expect(executeInference({ mode: "only_on_device", prompt })).rejects.toThrow("on_device_multiturn_unsupported");
  });
});

// Imported after the mock factory so the mocked module is used.
import { readObservedSource } from "@/src/inference/observed";
