import { describe, it, expect } from "vitest";
import { assertMetaSafe, MAX_META_STRING } from "@/src/domain/audit";
import { readObservedSource, explainSource } from "@/src/inference/observed";

describe("audit hygiene (INV-03)", () => {
  it("accepts short metadata", () => {
    expect(() => assertMetaSafe({ code: "approval_expired", findings: 3, ok: true })).not.toThrow();
  });

  it("rejects a long free-text string that could be raw document content", () => {
    const long = "alice@example.com ".repeat(10);
    expect(long.length).toBeGreaterThan(MAX_META_STRING);
    expect(() => assertMetaSafe({ note: long })).toThrow(/raw text leak/);
  });
});

describe("observed inference source (INV-23/30)", () => {
  it("reads the SDK-reported source only", () => {
    expect(readObservedSource({ response: { inferenceSource: "ON_DEVICE" } })).toBe("ON_DEVICE");
    expect(readObservedSource({ response: { inferenceSource: "IN_CLOUD" } })).toBe("IN_CLOUD");
    expect(readObservedSource({ response: {} })).toBe("UNKNOWN");
    expect(readObservedSource(null)).toBe("UNKNOWN");
  });

  it("does not infer source from latency", () => {
    expect(readObservedSource({ response: { latencyMs: 5 } })).toBe("UNKNOWN");
    expect(explainSource("UNKNOWN", "only_in_cloud")).toContain("untrusted");
  });
});
