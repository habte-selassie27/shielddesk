import { describe, it, expect, vi, afterEach } from "vitest";

const originalUA = navigator.userAgent;

afterEach(() => {
  vi.restoreAllMocks();
  delete (self as unknown as { LanguageModel?: unknown }).LanguageModel;
  Object.defineProperty(navigator, "userAgent", { value: originalUA, configurable: true });
});

describe("web capability gate (Chrome 148+)", () => {
  it("explains the correct version when the API is missing on Chrome 139", async () => {
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 Chrome/139.0.0.0 Safari/537.36", configurable: true,
    });
    const { probeLocalCapability } = await import("@/src/inference/capability");
    const status = await probeLocalCapability();
    expect(status.status).toBe("unavailable");
    expect(status.message).toContain("Chrome 148+");
  });

  it("trusts the observed API when LanguageModel is present", async () => {
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 Chrome/158.0.0.0 Safari/537.36", configurable: true,
    });
    (self as unknown as { LanguageModel: unknown }).LanguageModel = {
      availability: async () => "available",
    };
    vi.stubGlobal("navigator", navigator);
    const { probeLocalCapability } = await import("@/src/inference/capability");
    const status = await probeLocalCapability();
    expect(status.status).toBe("supported");
    expect(status.apiPresent).toBe(true);
  });
});
