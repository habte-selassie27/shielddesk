import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const rules = readFileSync("firestore.rules", "utf8");

describe("Firestore rules guard metadata-only storage", () => {
  it("scopes runs to the signed-in owner and forbids updates", () => {
    expect(rules).toContain("match /users/{uid}/runs/{runId}");
    expect(rules).toMatch(/allow read, delete: if owner\(uid\)/);
    expect(rules).toMatch(/allow update: if false/);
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
