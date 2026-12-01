import { describe, it, expect } from "vitest";
import { scanText, applyRedactions, normalizePersonName } from "@/src/privacy/scanner";
import {
  IPV6_DETECTOR,
  PRIVATE_KEY_DETECTOR,
  ACCESS_TOKEN_DETECTOR,
  compileCustomRule,
  runExtraDetectors,
} from "@/src/privacy/detectors";
import { createManualFinding } from "@/src/privacy/manual";
import { setReplacement } from "@/src/privacy/anonymization";

describe("cue-based name detection", () => {
  const namesIn = (text: string) =>
    scanText(text)
      .filter((finding) => finding.category === "name")
      .map((finding) => text.slice(finding.start, finding.end));

  it("does not report legal boilerplate that follows a signature or salutation cue", () => {
    expect(namesIn("Amendments must be in writing and signed by both Parties.")).toEqual([]);
    expect(namesIn("This Agreement is signed by the Client and the Vendor.")).toEqual([]);
    expect(namesIn("Dear All Staff,").concat(namesIn("Dear Hiring Team,"))).toEqual([]);
    expect(namesIn("Prepared by The Company.")).toEqual([]);
  });

  it("still reports real names after the same cues", () => {
    expect(namesIn("Signed by Priya Nair.")).toContain("Priya Nair");
    expect(namesIn("Dear Amara Okoro,")).toContain("Amara Okoro");
    expect(namesIn("Employee: Daniel Alemu")).toContain("Daniel Alemu");
    expect(namesIn("Represented by Ms. Selam Tadesse.")).toContain("Selam Tadesse");
  });

  it("stops the span before a following lowercase word", () => {
    // Greedy matching used to swallow the conjunction into the name.
    expect(namesIn("Signed by Priya Nair and countersigned by Dana Whitfield.")).toContain("Priya Nair");
    expect(normalizePersonName("Priya Nair and")).toBe("Priya Nair");
    expect(normalizePersonName("both Parties")).toBeNull();
    expect(normalizePersonName("All Staff")).toBeNull();
  });

  it("keeps a three-part name whole instead of truncating it", () => {
    // The recognizer allows up to three tokens; the normalizer must not shorten
    // that, or the finding would leave part of the name in the payload.
    expect(namesIn("Signed by Ana Maria Silva.")).toContain("Ana Maria Silva");
    expect(namesIn("Ms. Ana Maria Silva joined the call.")).toContain("Ana Maria Silva");
    expect(normalizePersonName("Ana Maria Silva")).toBe("Ana Maria Silva");
    expect(normalizePersonName("Ana Maria Silva and")).toBe("Ana Maria Silva");
  });
});

describe("modular recognizers", () => {
  it("detects full and compressed IPv6 addresses but rejects invalid groups", () => {
    const text = "Peer 2001:0db8:85a3:0000:0000:8a2e:0370:7334 and 2001:db8::1 and fe80::1%eth0.";
    const spans = IPV6_DETECTOR.detect(text).map((m) => text.slice(m.start, m.end));
    expect(spans).toContain("2001:0db8:85a3:0000:0000:8a2e:0370:7334");
    expect(spans).toContain("2001:db8::1");
    expect(spans.some((s) => s.startsWith("2001:db8:85a3:zzzz"))).toBe(false);
  });

  it("detects PEM private-key blocks as critical secrets", () => {
    // Built from parts so no credential-shaped literal lives in a tracked file.
    const dash = "-".repeat(5);
    const pem = `${dash}BEGIN RSA PRIVATE KEY${dash}\nMIIEowIBAAKCAQEA\n${dash}END RSA PRIVATE KEY${dash}`;
    const spans = PRIVATE_KEY_DETECTOR.detect(pem);
    expect(spans).toHaveLength(1);
    expect(pem.slice(spans[0].start, spans[0].end)).toContain(`${dash}BEGIN RSA PRIVATE KEY${dash}`);
    expect(PRIVATE_KEY_DETECTOR.confidence).toBe("high");
  });

  it("does not report ordinary words after an identifier label as account numbers", () => {
    const text = "Account no: AB1234. Invoice date 2026-11-10. Customer ID XY-9876.";
    const values = scanText(text)
      .filter((finding) => finding.category === "identifier")
      .map((finding) => text.slice(finding.start, finding.end));
    expect(values).toContain("AB1234");
    expect(values).toContain("XY-9876");
    expect(values).not.toContain("date");
  });

  it("detects bearer and labelled access tokens", () => {
    const text = "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig and access_token=abc123XYZ987";
    const spans = ACCESS_TOKEN_DETECTOR.detect(text).map((m) => text.slice(m.start, m.end));
    expect(spans.some((s) => s.includes("Bearer"))).toBe(true);
    expect(spans.some((s) => s.includes("abc123XYZ987"))).toBe(true);
  });

  it("compiles a bounded custom regex rule and rejects unsafe patterns", () => {
    const rule = compileCustomRule({ id: "tenant-id", pattern: "ACME-\\d{4,6}", category: "custom" });
    expect(rule.detect("Tenant ACME-00421 is internal.").map((m) => m.reason)).toContain("Custom rule: tenant-id");
    expect(() => compileCustomRule({ id: "evil", pattern: "(a+)+$", category: "custom" })).toThrow(/unsafe/);
    expect(() => compileCustomRule({ id: "long", pattern: "a".repeat(300), category: "custom" })).toThrow(/too long/);
  });

  it("runs extra detectors through scanText via options", () => {
    const text = "Hop via 2001:db8::1 using Bearer abc123XYZ987.";
    const findings = scanText(text, {
      detectors: [IPV6_DETECTOR, ACCESS_TOKEN_DETECTOR],
    });
    expect(findings.some((f) => f.category === "ip" && f.reason.includes("IPv6"))).toBe(true);
    expect(findings.some((f) => f.category === "secret" && f.reason.includes("token"))).toBe(true);
  });

  it("finishes a 200KB adversarial input well under the budget", () => {
    const text = "a".repeat(200_000) + " 2001:db8::1 Bearer abc123XYZ987";
    const started = performance.now();
    runExtraDetectors(text, [IPV6_DETECTOR, PRIVATE_KEY_DETECTOR, ACCESS_TOKEN_DETECTOR]);
    expect(performance.now() - started).toBeLessThan(250);
  });
});

describe("manual spans and replacement strategies", () => {
  it("creates a local-only manual finding with exact offsets", () => {
    const text = "Contact Jordan Smith about this.";
    const finding = createManualFinding(text, 8, 20, "PERSON");
    expect(finding.source).toBe("manual");
    expect(text.slice(finding.start, finding.end)).toBe("Jordan Smith");
    expect(finding.value).toBe("Jordan Smith");
  });

  it("supports full removal and user-defined replacement labels", () => {
    const text = "Email alice@example.com or call +1 415 555 0100.";
    const findings = scanText(text);
    const email = findings.find((f) => f.category === "email");
    const phone = findings.find((f) => f.category === "phone");
    expect(email && phone).toBeTruthy();
    const relabeled = setReplacement(findings, [email!.id], { kind: "label", label: "[CONTACT_REMOVED]" });
    const removed = setReplacement(relabeled, [phone!.id], { kind: "remove" });
    const { sanitized } = applyRedactions(text, removed);
    expect(sanitized).toContain("[CONTACT_REMOVED]");
    expect(sanitized).not.toContain("alice@example.com");
    expect(sanitized).not.toContain("415 555 0100");
  });
});
