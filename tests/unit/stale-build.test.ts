import { describe, it, expect } from "vitest";
import { deployedEntryFromHtml, isStaleBuild } from "@/src/lib/staleBuild";

/**
 * Regression for the "fixed but still failing" confusion: a tab that stays open
 * across a deploy keeps running the old bundle, so a shipped fix looks broken.
 * The shell must be able to tell that its entry bundle is no longer the served one.
 */
describe("stale build detection", () => {
  const html = `<!doctype html><html><head><script type="module" crossorigin src="/assets/index-oUMtdkQ8.js"></script></head></html>`;

  it("extracts the deployed entry bundle", () => {
    expect(deployedEntryFromHtml(html)).toBe("/assets/index-oUMtdkQ8.js");
  });

  it("reports stale when the running bundle differs from the deployed one", () => {
    expect(isStaleBuild("https://app.example/assets/index-DMGKEYFL.js", html)).toBe(true);
  });

  it("reports fresh when the running bundle matches the deployed one", () => {
    expect(isStaleBuild("https://app.example/assets/index-oUMtdkQ8.js", html)).toBe(false);
  });

  it("never reports stale for a dev server or an unexpected response", () => {
    const devHtml = `<script type="module" src="/src/main.tsx"></script>`;
    expect(deployedEntryFromHtml(devHtml)).toBeNull();
    expect(isStaleBuild("http://localhost:3000/src/main.tsx", devHtml)).toBe(false);
  });
});
