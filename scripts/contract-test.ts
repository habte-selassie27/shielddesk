// scripts/contract-test.ts — runs the real A–E spike and records observed results.
// Requires a dev server at SMOKE_URL (default http://localhost:3000) with real
// Firebase config in .env.local. Never prints or stores tokens or document text.

import { appendFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const base = (process.env.SMOKE_URL ?? "http://localhost:3000").replace(/\/$/, "");

async function main(): Promise<void> {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  try {
    await page.goto(`${base}/spike`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Check environment" }).click();
    await page.waitForTimeout(2000);
    const environment = await page.locator("main > div").nth(1).innerText();
    await page.getByRole("button", { name: /Run all four/ }).click();
    await page.waitForTimeout(25_000);
    const rows = await page.locator("table").allInnerTexts();
    const report = await page.locator("pre").allInnerTexts();

    const stamp = new Date().toISOString();
    const section = `
### @live run — ${stamp}

Base URL: \`${base}\` (fixed non-sensitive prompt only; no document text used).

\`\`\`text
${environment.trim()}
\`\`\`

Results table:

\`\`\`text
${rows.join("\n").trim()}
\`\`\`

SDK report:

\`\`\`json
${report.join("\n").trim()}
\`\`\`
`;
    appendFileSync("docs/contract-test-log.md", section);
    console.log(`Appended @live contract result to docs/contract-test-log.md (${stamp})`);
    console.log((rows[0] ?? "no results table").split("\n").slice(0, 6).join("\n"));
  } finally {
    await browser.close();
  }
}

void main().catch((error: unknown) => {
  console.error("contract test failed:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
