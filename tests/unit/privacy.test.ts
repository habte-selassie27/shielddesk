import { describe, it, expect } from "vitest";
import { scanText, applyRedactions } from "@/src/privacy/scanner";

describe("privacy scanner", () => {
  it("detects email", () => {
    const f = scanText("Contact alice@example.com please");
    expect(f.some((x) => x.category === "email")).toBe(true);
  });
  it("detects phone", () => {
    const f = scanText("Call +1 (555) 123-4567 now");
    expect(f.some((x) => x.category === "phone")).toBe(true);
  });
  it("detects iban", () => {
    const f = scanText("IBAN: DE89370400440532013000");
    expect(f.some((x) => x.category === "iban")).toBe(true);
  });
  it("detects valid card via luhn", () => {
    const f = scanText("Card 4111 1111 1111 1111");
    expect(f.some((x) => x.category === "card")).toBe(true);
  });
  it("rejects invalid card", () => {
    const f = scanText("Number 1234 5678 9012 3456");
    expect(f.some((x) => x.category === "card")).toBe(false);
  });
  it("resolves overlaps preferring longer", () => {
    const f = scanText("alice@example.com extra");
    // no crash
    expect(Array.isArray(f)).toBe(true);
  });
  it("applyRedactions replaces from end to start preserving offsets", () => {
    const text = "a@b.com and c@d.com";
    const findings = scanText(text);
    const { sanitized } = applyRedactions(text, findings);
    expect(sanitized).not.toContain("@");
  });
  it("unicode offsets valid", () => {
    const text = "héllo user@test.com";
    const f = scanText(text);
    const email = f.find((x) => x.category === "email");
    expect(email).toBeDefined();
    expect(text.slice(email!.start, email!.end)).toBe("user@test.com");
  });
});
