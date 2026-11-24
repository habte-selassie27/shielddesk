import { describe, it, expect } from "vitest";
import { RunSchema, FindingSchema } from "@/src/domain/schemas";

describe("schema validation", () => {
  it("validates run", () => {
    const r = RunSchema.safeParse({ id: "1", policy: "local-only", observedMode: "local", status: "completed", createdAt: 1 });
    expect(r.success).toBe(true);
  });
  it("rejects invalid run", () => {
    const r = RunSchema.safeParse({ id: "1", policy: "bad", observedMode: "local", status: "completed", createdAt: 1 });
    expect(r.success).toBe(false);
  });
  it("validates finding offsets", () => {
    const f = FindingSchema.safeParse({ id: "f", start: 0, end: 5, category: "email", replacement: "[EMAIL]", source: "rule" });
    expect(f.success).toBe(true);
  });
});
