import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Regression: `401 Firebase App Check token is invalid` on a correctly
 * registered debug token.
 *
 * The App Check token exchange succeeded (the debug token was registered) yet
 * every cloud run failed, because replay protection is enforced for Firebase AI
 * Logic in this project: the proxy only accepts a freshly minted, single-use
 * token, and rejects the cached session token the SDK sends by default.
 *
 * Two things must stay true:
 *  1. `getAI` is created with `useLimitedUseAppCheckTokens: true` so the AI SDK
 *     asks App Check for a limited-use token per request.
 *  2. The capability probe mints that same kind of token, otherwise the UI
 *     reports `token_ok` while every dispatch is rejected.
 */

const getAISpy = vi.fn(() => ({}));
vi.mock("firebase/ai", () => ({
  getAI: (...args: unknown[]) => getAISpy(...args),
  getGenerativeModel: vi.fn(() => ({})),
  InferenceMode: {
    ONLY_ON_DEVICE: "only_on_device",
    PREFER_ON_DEVICE: "prefer_on_device",
    PREFER_IN_CLOUD: "prefer_in_cloud",
    ONLY_IN_CLOUD: "only_in_cloud",
  },
  GoogleAIBackend: vi.fn(function GoogleAIBackend() {}),
}));

vi.mock("@/src/inference/firebaseClient", () => ({
  getFirebaseApp: vi.fn(() => ({ name: "test" })),
  initAppCheck: vi.fn(),
  probeAppCheckStatus: vi.fn(),
  mintProbeToken: vi.fn(),
}));

vi.mock("@/src/inference/config", () => ({
  getConfig: () => ({ cloudModel: "" }),
}));

const getLimitedUseTokenSpy = vi.fn(async () => ({ token: "limited-use-token" }));
const getTokenSpy = vi.fn(async () => ({ token: "session-token" }));

vi.mock("firebase/app-check", () => ({
  initializeAppCheck: vi.fn(),
  CustomProvider: vi.fn(),
  ReCaptchaEnterpriseProvider: vi.fn(),
  ReCaptchaV3Provider: vi.fn(),
  getLimitedUseToken: (...args: unknown[]) => getLimitedUseTokenSpy(...(args as [])),
  getToken: (...args: unknown[]) => getTokenSpy(...(args as [])),
}));

import { createModel } from "@/src/inference/modes";
import type { AppCheck } from "firebase/app-check";

describe("App Check limited-use tokens (replay protection)", () => {
  beforeEach(() => {
    getAISpy.mockClear();
    getLimitedUseTokenSpy.mockClear();
    getTokenSpy.mockClear();
  });

  it("creates the AI instance with useLimitedUseAppCheckTokens enabled", () => {
    createModel({ mode: "only_in_cloud" });
    expect(getAISpy).toHaveBeenCalledTimes(1);
    const options = getAISpy.mock.calls[0][1] as { useLimitedUseAppCheckTokens?: boolean };
    expect(options.useLimitedUseAppCheckTokens).toBe(true);
  });

  it("mints a limited-use token for the capability probe", async () => {
    // The module is mocked above for `modes.ts`; pull the real implementation
    // here. Its `firebase/app-check` import still resolves to the spies below.
    const actual = await vi.importActual<typeof import("@/src/inference/firebaseClient")>(
      "@/src/inference/firebaseClient",
    );
    const ac = {} as AppCheck;
    const result = await actual.mintProbeToken(ac);
    expect(getLimitedUseTokenSpy).toHaveBeenCalledWith(ac);
    expect(getTokenSpy).not.toHaveBeenCalled();
    expect(result.token).toBe("limited-use-token");
  });
});
