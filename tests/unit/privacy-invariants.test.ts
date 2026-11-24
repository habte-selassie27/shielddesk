import { describe, it, expect } from "vitest";
import { scanText, applyRedactions, assignPlaceholders, effectiveFindings } from "@/src/privacy/scanner";
import { buildPayload, serializePayload } from "@/src/domain/payload";
import { reidentify } from "@/src/privacy/reidentify";

const SECRET_DOC = `Contact alice@example.com. API key sk-live-EXAMPLE51H8QX2M4T7B. Card 4111 1111 1111 1111.`;

describe("privacy firewall invariants", () => {
  it("locked secrets stay redacted even when the user rejects the finding", () => {
    const findings = scanText(SECRET_DOC);
    const secret = findings.find((f) => f.category === "secret");
    expect(secret).toBeDefined();
    expect(secret?.locked).toBe(true);
    const rejected = findings.map((f) => (f.id === secret?.id ? { ...f, accepted: false } : f));
    expect(effectiveFindings(rejected).some((f) => f.id === secret?.id)).toBe(true);
    const { sanitized } = applyRedactions(SECRET_DOC, rejected);
    expect(sanitized).not.toContain("sk-live-EXAMPLE51H8QX2M4T7B");
  });

  it("a locked secret can only be excluded after the unlock path", () => {
    const findings = scanText(SECRET_DOC);
    const secret = findings.find((f) => f.category === "secret")!;
    const unlocked = findings.map((f) => (f.id === secret.id ? { ...f, accepted: false, unlocked: true } : f));
    expect(effectiveFindings(unlocked).some((f) => f.id === secret.id)).toBe(false);
  });

  it("payload contains no original value for redacted findings", () => {
    const findings = scanText(SECRET_DOC);
    const { sanitized } = applyRedactions(SECRET_DOC, findings);
    const payload = serializePayload(buildPayload("summarize", sanitized, undefined, "m"));
    for (const finding of findings) {
      const original = SECRET_DOC.slice(finding.start, finding.end);
      expect(payload).not.toContain(original);
    }
  });

  it("placeholder assignment is stable within a payload and case-insensitive", () => {
    const findings = [
      { ...scanText("a@b.com")[0], value: "a@b.com" },
      { ...scanText("a@b.com")[0], id: "second", value: "A@B.COM" },
    ] as Parameters<typeof assignPlaceholders>[0];
    const assigned = assignPlaceholders(findings);
    expect(assigned[0].replacement).toBe(assigned[1].replacement);
  });

  it("re-identification restores originals locally and flags invented placeholders", () => {
    const result = reidentify("Contact [EMAIL_1] about [PERSON_9].", [
      { placeholder: "[EMAIL_1]", original: "alice@example.com" },
    ]);
    expect(result.text).toBe("Contact alice@example.com about [PERSON_9].");
    expect(result.unknownTokens).toEqual(["[PERSON_9]"]);
  });
});
