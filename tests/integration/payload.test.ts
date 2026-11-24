import { describe, it, expect } from "vitest";
import { scanText } from "@/src/privacy/scanner";
import { Redactor } from "@/src/privacy/redactor";
import { buildPayload, serializePayload } from "@/src/domain/payload";

describe("payload contains no raw sensitive data", () => {
  it("sanitized payload excludes email", () => {
    const text = "Contact alice@example.com for details";
    const findings = scanText(text);
    const { sanitized } = Redactor.apply(text, findings);
    const payload = buildPayload("summarize", sanitized, undefined, "m");
    const serialized = serializePayload(payload);
    expect(serialized).not.toContain("alice@example.com");
    expect(serialized).toContain("[EMAIL_1]");
  });
});
