import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const ROUTES = [
  "/", "/app", "/app/workspace", "/app/privacy",
  "/app/inspector", "/app/benchmark", "/app/settings",
];

for (const route of ROUTES) {
  test(`no critical/serious accessibility issues on ${route}`, async ({ page }) => {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    const severe = results.violations
      .filter((v) => v.impact === "critical" || v.impact === "serious")
      .map((v) => `${v.id}(${v.nodes.length})`);
    expect(severe).toEqual([]);
  });
}
