import { test, expect } from "@playwright/test";

test("landing loads with the privacy explanation", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Confidential documents");
  await expect(page.getByLabel("Data location")).toBeVisible();
});

test("workspace route loads", async ({ page }) => {
  await page.goto("/app/workspace");
  await expect(page.getByRole("heading", { name: "Workspace" })).toBeVisible();
});

test("sample -> local scan -> payload -> approval -> fail-closed cloud run", async ({ page }) => {
  await page.goto("/app/workspace");
  await page.getByRole("button", { name: /Load sample document/ }).click();
  await page.getByRole("link", { name: /Synthetic credit review/ }).click();

  await page.getByRole("button", { name: "Scan locally" }).click();
  await expect(page.getByRole("heading", { name: /Findings \(\d+\)/ })).toBeVisible();

  await page.getByRole("button", { name: "Build sanitized payload" }).click();
  const payload = page.getByTestId("payload-preview");
  await expect(payload).toBeVisible();
  const payloadText = await payload.innerText();
  expect(payloadText).not.toContain("john.miller@acme-holdings.example");
  expect(payloadText).not.toContain("sk-LIVE-EXAMPLE51H8QX2M4T7B");

  await page.getByRole("button", { name: "Approve this payload" }).click();
  await expect(page.getByTestId("approval-card")).toBeVisible();
  await expect(page.getByText("Single use")).toBeVisible();

  await page.getByRole("button", { name: "Run cloud analysis" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
});

test("secret lock requires a typed UNLOCK confirmation", async ({ page }) => {
  await page.goto("/app/workspace");
  await page.getByRole("button", { name: /Load sample document/ }).click();
  await page.getByRole("link", { name: /Synthetic credit review/ }).click();
  await page.getByRole("button", { name: "Scan locally" }).click();

  const secretRow = page.locator("li").filter({ hasText: "Credential / API key" }).first();
  await secretRow.getByRole("checkbox").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Confirm unlock" })).toBeDisabled();
  await dialog.getByLabel("Type UNLOCK").fill("UNLOCK");
  await expect(dialog.getByRole("button", { name: "Confirm unlock" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
});

test("editing after approval invalidates the approval", async ({ page }) => {
  await page.goto("/app/workspace");
  await page.getByRole("button", { name: /Load sample document/ }).click();
  await page.getByRole("link", { name: /Synthetic credit review/ }).click();
  await page.getByRole("button", { name: "Scan locally" }).click();
  await page.getByRole("button", { name: "Build sanitized payload" }).click();
  await page.getByRole("button", { name: "Approve this payload" }).click();
  await expect(page.getByTestId("approval-card")).toBeVisible();

  await page.getByLabel("Document text").press("End");
  await page.getByLabel("Document text").type(" X");
  await page.getByRole("tab", { name: "approval" }).click();
  await expect(page.getByText("No approval. Build a payload, then approve it.")).toBeVisible();
});

test("only_on_device never sends an AI network request", async ({ page }) => {
  const aiRequests: string[] = [];
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (/generativelanguage|firebaseio|aiplatform|googleapis.*ai/.test(url)) aiRequests.push(url);
    await route.continue();
  });
  await page.goto("/app/workspace");
  await page.getByRole("button", { name: /Load sample document/ }).click();
  await page.getByRole("link", { name: /Synthetic credit review/ }).click();
  await page.getByRole("button", { name: "Scan locally" }).click();

  // Start observing only after the document is loaded; local analysis is the action under test.
  aiRequests.length = 0;
  await page.getByRole("button", { name: "Local-only analysis" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(aiRequests).toEqual([]);
});

test("Demo Mode labels scripted output and does not claim a real source", async ({ page }) => {
  await page.goto("/app/settings");
  await page.getByLabel("Demo Mode (scripted, labeled outputs)").check();
  await page.goto("/app/workspace");
  await page.getByRole("button", { name: /Load sample document/ }).click();
  await page.getByRole("link", { name: /Synthetic credit review/ }).click();
  await page.getByRole("button", { name: "Scan locally" }).click();
  await page.getByRole("button", { name: "Build sanitized payload" }).click();
  await page.getByRole("button", { name: "Approve this payload" }).click();
  await page.getByRole("button", { name: "Run cloud analysis" }).click();
  await expect(page.getByText("SIMULATED · Scripted demo output")).toBeVisible();
  await expect(page.getByTestId("analysis-result")).toContainText(/no inference ran/);
});

test("spike harness is labeled and reports environment facts", async ({ page }) => {
  await page.goto("/spike");
  await expect(page.getByText("VERIFICATION HARNESS")).toBeVisible();
  await page.getByRole("button", { name: "Check environment" }).click();
  await expect(page.getByText("LanguageModel.availability()")).toBeVisible();
  await expect(page.getByRole("button", { name: "B · ONLY_IN_CLOUD" })).toBeVisible();
});

test("keyboard navigation reaches the workspace", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const focusedHref = await page.evaluate(() => document.activeElement?.getAttribute("href"));
  expect(focusedHref).toBeTruthy();
});

test("workspace is usable at a 390px viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/workspace");
  await expect(page.getByRole("heading", { name: "Workspace" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(8);
});
