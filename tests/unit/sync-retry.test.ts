import { describe, it, expect } from "vitest";
import { computeBackoffMs, shouldRetry } from "@/src/lib/sync/syncRetry";

describe("sync retry backoff", () => {
  it("grows exponentially and is capped", () => {
    expect(computeBackoffMs(0, 1)).toBe(1000);
    expect(computeBackoffMs(1, 1)).toBe(2000);
    expect(computeBackoffMs(10, 1)).toBe(30000);
  });

  it("respects the attempt limit", () => {
    expect(shouldRetry(1)).toBe(true);
    expect(shouldRetry(5)).toBe(false);
  });
});
