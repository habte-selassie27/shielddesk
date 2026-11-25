import { describe, it, expect } from "vitest";
import { decide, isModeAllowed } from "@/src/inference/router";
import type { CapabilityStatus, InferenceModeId, Sensitivity } from "@/src/domain/types";

const caps = (overrides: Partial<CapabilityStatus> = {}): CapabilityStatus => ({
  status: "supported",
  appCheck: "token_ok",
  ...overrides,
});

const approval = { expiresAt: Date.now() + 60_000 };

describe("inference router policy (Part 10.3, INV-20/21/24)", () => {
  const table: Array<[InferenceModeId, Sensitivity, boolean]> = [
    ["only_on_device", "raw_sensitive", true],
    ["only_on_device", "sanitized_approved", true],
    ["only_on_device", "non_sensitive", true],
    ["only_in_cloud", "raw_sensitive", false],
    ["only_in_cloud", "sanitized_approved", true],
    ["only_in_cloud", "non_sensitive", false],
    ["prefer_on_device", "raw_sensitive", false],
    ["prefer_on_device", "sanitized_approved", true],
    ["prefer_on_device", "non_sensitive", true],
    ["prefer_in_cloud", "raw_sensitive", false],
    ["prefer_in_cloud", "sanitized_approved", true],
    ["prefer_in_cloud", "non_sensitive", true],
  ];

  it.each(table)("%s + %s -> allowed=%s", (mode, sensitivity, allowed) => {
    expect(isModeAllowed(mode, sensitivity).allowed).toBe(allowed);
  });

  it("blocks ONLY_ON_DEVICE when the local model is not available", () => {
    expect(decide({ mode: "only_on_device", sensitivity: "raw_sensitive", caps: caps({ status: "unavailable" }) })).toEqual({
      go: false,
      reason: "local_model_not_available",
    });
    expect(decide({ mode: "only_on_device", sensitivity: "raw_sensitive", caps: caps({ status: "downloading" }) })).toEqual({
      go: false,
      reason: "local_model_downloading",
    });
  });

  it("requires a verified App Check token for cloud runs", () => {
    expect(
      decide({
        mode: "only_in_cloud",
        sensitivity: "sanitized_approved",
        caps: caps({ appCheck: "token_failed" }),
        approval,
      }),
    ).toEqual({ go: false, reason: "app_check_failed" });
    expect(
      decide({
        mode: "only_in_cloud",
        sensitivity: "sanitized_approved",
        caps: caps({ appCheck: "unknown" }),
        approval,
      }),
    ).toEqual({ go: false, reason: "app_check_failed" });
  });

  it("blocks an expired or already-used approval", () => {
    expect(
      decide({
        mode: "only_in_cloud",
        sensitivity: "sanitized_approved",
        caps: caps(),
        approval: { expiresAt: 1 },
        now: 100,
      }),
    ).toEqual({ go: false, reason: "approval_expired" });
    expect(
      decide({
        mode: "only_in_cloud",
        sensitivity: "sanitized_approved",
        caps: caps(),
        approval: { expiresAt: 1000, usedAt: 10 },
        now: 100,
      }),
    ).toEqual({ go: false, reason: "approval_used" });
  });

  it("blocks every cloud-capable mode when the kill switch is on, but keeps local-only", () => {
    const cases: Array<[InferenceModeId, Sensitivity]> = [
      ["only_in_cloud", "sanitized_approved"],
      ["prefer_on_device", "non_sensitive"],
      ["prefer_in_cloud", "non_sensitive"],
    ];
    for (const [mode, sensitivity] of cases) {
      expect(decide({ mode, sensitivity, caps: caps(), approval, killCloudRuns: true })).toEqual({
        go: false,
        reason: "cloud_killed",
      });
    }
    expect(
      decide({ mode: "only_on_device", sensitivity: "raw_sensitive", caps: caps(), killCloudRuns: true }),
    ).toEqual({ go: true, mode: "only_on_device" });
  });

  it("allows an approved cloud run with all checks satisfied", () => {
    expect(decide({ mode: "only_in_cloud", sensitivity: "sanitized_approved", caps: caps(), approval, now: 1 })).toEqual({
      go: true,
      mode: "only_in_cloud",
    });
  });
});
