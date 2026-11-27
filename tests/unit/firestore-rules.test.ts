import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const rules = readFileSync("firestore.rules", "utf8");

describe("Firestore rules guard metadata-only storage", () => {
  it("scopes runs and audit events to the signed-in owner", () => {
    expect(rules).toContain("match /users/{uid}/runs/{runId}");
    expect(rules).toContain("match /users/{uid}/audit/{eventId}");
    expect(rules).toMatch(/allow read, delete: if owner\(uid\)/);
    // Updates are only allowed when the payload is byte-identical, so retries are
    // idempotent without permitting mutation of a delivered record.
    expect(rules).toMatch(/allow update: if owner\(uid\) && valid(?:Run|Audit)\(\) && resource\.data == request\.resource\.data/);
  });

  it("has no field that could hold raw text, a title or a placeholder map", () => {
    const allowlist = rules.slice(rules.indexOf("hasOnly(["), rules.indexOf("])") + 2);
    for (const forbidden of ["'text'", "'title'", "'original'", "'map'", "'document'"]) {
      expect(allowlist).not.toContain(forbidden);
    }
  });

  it("validates status and observed source values", () => {
    expect(rules).toContain("'succeeded'");
    expect(rules).toContain("'blocked'");
    expect(rules).toContain("'unknown'");
  });
});
