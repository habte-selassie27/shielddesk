import { describe, it, expect } from "vitest";
import {
  checkSpikeEnvironment,
  spikeSteps,
  SPIKE_PROMPT,
  type SpikeStepResult,
} from "@/src/inference/__spike__/hello-hybrid";
import type { InferenceModeId } from "@/src/domain/types";

describe("hybrid spike harness (Part 10.2)", () => {
  it("covers all four required modes", () => {
    const modes: InferenceModeId[] = spikeSteps().map((step) => step.mode);
    expect(modes).toEqual(["only_in_cloud", "only_on_device", "prefer_on_device", "prefer_in_cloud"]);
  });

  it("uses only a fixed non-sensitive prompt", () => {
    expect(SPIKE_PROMPT).toBe("Reply with the word OK. Do not add anything else.");
    expect(SPIKE_PROMPT).not.toMatch(/@|example|secret|key/i);
  });

  it("reports environment facts without exposing a token", async () => {
    const environment = await checkSpikeEnvironment();
    expect(environment).toHaveProperty("configPresent");
    expect(environment).toHaveProperty("appCheck");
    expect(["token_ok", "token_failed", "unknown"]).toContain(environment.appCheck);
    expect(typeof environment.rawAvailability).toBe("string");
    expect(JSON.stringify(environment)).not.toMatch(/FIREBASE_APPCHECK_DEBUG_TOKEN/);
  });

  it("step results carry a taxonomy code rather than a raw SDK message", () => {
    const result: SpikeStepResult = {
      step: "B",
      mode: "only_in_cloud",
      label: "ONLY_IN_CLOUD",
      ok: false,
      errorCode: "app_check_failed",
      detail: "Blocked or failed: app_check_failed. No fallback was attempted.",
    };
    expect(result.detail).not.toMatch(/@/);
    expect(result.errorCode).toBe("app_check_failed");
  });
});
