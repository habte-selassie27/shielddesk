import { describe, it, expect } from "vitest";
import { scanText } from "@/src/privacy/scanner";
import type { FindingCategory } from "@/src/domain/types";
import email from "../fixtures/detectors/email.json";
import phone from "../fixtures/detectors/phone.json";
import iban from "../fixtures/detectors/iban.json";
import card from "../fixtures/detectors/card.json";
import identifier from "../fixtures/detectors/identifier.json";
import secret from "../fixtures/detectors/secret.json";
import ip from "../fixtures/detectors/ip.json";
import address from "../fixtures/detectors/address.json";
import name from "../fixtures/detectors/name.json";

interface Fixture {
  positives: string[];
  negatives: string[];
  adversarial: string;
  /** Known false negatives, pinned so an improvement fails the suite loudly. */
  misses?: string[];
}

const CASES: Array<{ category: FindingCategory; fixture: Fixture }> = [
  { category: "email", fixture: email },
  { category: "phone", fixture: phone },
  { category: "iban", fixture: iban },
  { category: "card", fixture: card },
  { category: "identifier", fixture: identifier },
  { category: "secret", fixture: secret },
  { category: "ip", fixture: ip },
  { category: "address", fixture: address },
  { category: "name", fixture: name },
];

describe("per-detector ground-truth fixtures", () => {
  for (const { category, fixture } of CASES) {
    describe(category, () => {
      it("has at least 10 positive and 10 negative examples", () => {
        expect(fixture.positives.length).toBeGreaterThanOrEqual(10);
        expect(fixture.negatives.length).toBeGreaterThanOrEqual(10);
      });

      it("finds every positive example", () => {
        for (const text of fixture.positives) {
          const found = scanText(text, { now: 1 }).some((f) => f.category === category);
          expect(found, `expected ${category} in: ${text}`).toBe(true);
        }
      });

      it("rejects every negative example", () => {
        for (const text of fixture.negatives) {
          const found = scanText(text, { now: 1 }).some((f) => f.category === category);
          expect(found, `unexpected ${category} in: ${text}`).toBe(false);
        }
      });

      const misses = fixture.misses;
      if (misses) {
        it("documents the known false negatives for this heuristic", () => {
          for (const text of misses) {
            const found = scanText(text, { now: 1 }).some((f) => f.category === category);
            expect(
              found,
              `known miss is now detected — move it to "positives": ${text}`,
            ).toBe(false);
          }
        });
      }

      it("finishes a ~200 KB adversarial fixture within 250 ms for this detector", () => {
        expect(fixture.adversarial.length).toBeGreaterThan(150_000);
        const started = performance.now();
        scanText(fixture.adversarial, { now: 1, enabled: [category] });
        expect(performance.now() - started).toBeLessThan(250);
      });
    });
  }
});

describe("finding provenance metadata", () => {
  it("records a versioned detector id, validation result and injected timestamp", () => {
    const findings = scanText("Card 4111 1111 1111 1111 and mail a@b.co.", { now: 1234 });
    const card = findings.find((f) => f.category === "card");
    const mail = findings.find((f) => f.category === "email");
    expect(card).toMatchObject({
      detectorId: "regex.card.luhn.v1", validation: "validated", detectedAt: 1234,
    });
    expect(mail).toMatchObject({
      detectorId: "regex.email.v1", validation: "pattern-only", detectedAt: 1234,
    });
  });
});

describe("NFC normalization offset map", () => {
  it("keeps findings on the original composed character offsets", () => {
    // 'e' + combining acute accent is two code units; NFC composes it to one.
    const original = "Contact jose\u0065\u0301@example.com today.";
    const findings = scanText(original, { now: 1 });
    const email = findings.find((f) => f.category === "email");
    expect(email).toBeTruthy();
    // Offsets must address the ORIGINAL (decomposed) code units, not the
    // normalized copy the detectors actually scanned.
    expect(original.slice(email!.start, email!.end)).toBe("jose\u0065\u0301@example.com");
  });
});
