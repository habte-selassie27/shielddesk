import { describe, it, expect, vi } from "vitest";
import { probeWithRetry, getAppCheckProbeError } from "@/src/inference/firebaseClient";

/**
 * Regression: one transient App Check exchange failure used to become a
 * permanent "verification failed" for the page. Retry once so a cold tab or a
 * flaky link recovers, but never more than once — a real misconfiguration must
 * still fail closed.
 */
describe("App Check probe retry", () => {
  it("recovers from a single transient failure", async () => {
    const mint = vi.fn()
      .mockRejectedValueOnce(new Error("network hiccup"))
      .mockResolvedValueOnce({ token: "limited-use" });
    const verdict = await probeWithRetry(mint, true, 0);
    expect(verdict).toBe("token_ok");
    expect(mint).toHaveBeenCalledTimes(2);
    expect(getAppCheckProbeError()).toBeNull();
  });

  it("fails closed after two failures", async () => {
    const mint = vi.fn().mockRejectedValue(new Error("not registered"));
    const verdict = await probeWithRetry(mint, true, 0);
    expect(verdict).toBe("token_failed");
    expect(mint).toHaveBeenCalledTimes(2);
    expect(getAppCheckProbeError()).toContain("not registered");
  });

  it("never retries when retry is disabled", async () => {
    const mint = vi.fn().mockRejectedValue(new Error("offline"));
    expect(await probeWithRetry(mint, false, 0)).toBe("token_failed");
    expect(mint).toHaveBeenCalledTimes(1);
  });
});
