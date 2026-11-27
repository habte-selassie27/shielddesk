import { describe, it, expect } from "vitest";
import { planAppCheck } from "@/src/inference/firebaseClient";

// Regression: a hosted/production build with only a debug token configured
// produced no App Check provider at all, so the SDK sent no token and every
// cloud call failed with `401 Firebase App Check token is invalid`.
describe("App Check provider plan", () => {
  it("honours a pinned debug token in a production build", () => {
    const plan = planAppCheck({
      debugToken: "e48f8b6b-cb67-4ea9-af50-49ba09552677",
      isDev: false,
      isTest: false,
    });
    expect(plan.provider).toBe("debug");
    expect(plan.debugToken).toBe("e48f8b6b-cb67-4ea9-af50-49ba09552677");
  });

  it("refuses auto-generated tokens in production", () => {
    const plan = planAppCheck({ debugToken: "true", isDev: false, isTest: false });
    expect(plan.provider).toBe("none");
    expect(plan.reason).toContain("dev-only");
  });

  it("allows auto-generated tokens in dev", () => {
    const plan = planAppCheck({ debugToken: "true", isDev: true, isTest: false });
    expect(plan.provider).toBe("debug");
    expect(plan.debugToken).toBe(true);
  });

  it("prefers a reCAPTCHA site key over any debug token", () => {
    const plan = planAppCheck({
      siteKey: "recaptcha-site-key",
      debugToken: "pinned-token",
      isDev: true,
      isTest: false,
    });
    expect(plan.provider).toBe("recaptcha");
  });

  it("reports no provider when nothing is configured", () => {
    expect(planAppCheck({ isDev: false, isTest: false }).provider).toBe("none");
  });

  it("is disabled under vitest so unit tests never reach the network", () => {
    const plan = planAppCheck({ debugToken: "pinned-token", isDev: true, isTest: true });
    expect(plan.provider).toBe("none");
  });
});
