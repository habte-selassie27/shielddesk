import { test, expect, type Page } from "@playwright/test";
import { DEMO_DOCUMENT } from "../../frontend/src/features/demo";

/** Creates a local document by pasting synthetic text — no sample-loading feature. */
async function openSensitiveDocument(page: Page): Promise<void> {
  await page.goto("/app/workspace");
  await page.getByLabel("Document title").fill("Vendor review");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("link", { name: "Vendor review" }).click();
  await expect(page.getByLabel("Document text")).toBeVisible();
  await page.getByLabel("Document text").fill(DEMO_DOCUMENT);
  // Wait for the local autosave (600 ms) before navigating away.
  await page.waitForTimeout(800);
}

test("landing loads with the privacy explanation", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Confidential documents");
  await expect(page.getByLabel("Data location")).toBeVisible();
});

test("workspace route loads", async ({ page }) => {
  await page.goto("/app/workspace");
  await expect(page.getByRole("heading", { name: "Workspace" })).toBeVisible();
});

test("paste -> local scan -> payload -> approval -> fail-closed cloud run", async ({ page }) => {
  await openSensitiveDocument(page);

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
  await openSensitiveDocument(page);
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
  await openSensitiveDocument(page);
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
  await openSensitiveDocument(page);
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
  await openSensitiveDocument(page);
  await page.getByRole("button", { name: "Scan locally" }).click();
  await page.getByRole("button", { name: "Build sanitized payload" }).click();
  await page.getByRole("button", { name: "Approve this payload" }).click();
  await page.getByRole("button", { name: "Run cloud analysis" }).click();
  await expect(page.getByText("SIMULATED · Scripted demo output")).toBeVisible();
  await expect(page.getByTestId("analysis-result")).toContainText(/no inference ran/);
});

test("one request ID links Workspace result to Inspector trace", async ({ page }) => {
  await openSensitiveDocument(page);
  await page.getByRole("button", { name: "Scan locally" }).click();
  await page.getByRole("button", { name: "Build sanitized payload" }).click();
  await page.getByRole("button", { name: "Approve this payload" }).click();
  await page.getByRole("button", { name: "Run cloud analysis" }).click();
  await expect(page.getByText(/Request ID: req_/)).toBeVisible();
  const id = (await page.getByText(/Request ID: req_/).first().innerText()).match(/req_[a-z0-9-]+/)?.[0];
  expect(id).toBeTruthy();
  await page.getByRole("link", { name: "Inference Inspector" }).click();
  await expect(page.getByRole("cell", { name: id!.slice(0, 14) })).toBeVisible();
});

test("privacy before/after shows original and sanitized payload", async ({ page }) => {
  await openSensitiveDocument(page);
  await page.getByRole("button", { name: "Scan locally" }).click();
  await page.getByRole("button", { name: "Build sanitized payload" }).click();
  const compare = page.getByTestId("privacy-before-after");
  await expect(compare).toBeVisible();
  await expect(compare).toContainText("Original document");
  await expect(compare).toContainText("Sanitized payload (exact bytes)");
  await expect(compare).toContainText("[EMAIL_1]");
});

test("editor find/replace and version history work locally", async ({ page }) => {
  await openSensitiveDocument(page);
  await page.getByRole("button", { name: "Find and replace" }).click();
  await page.getByLabel("Find text").fill("John Miller");
  await page.getByLabel("Replace text").fill("Maya Test");
  await page.getByRole("button", { name: "Replace all" }).click();
  await expect(page.getByLabel("Document text")).toHaveValue(/Maya Test/);
  await page.getByRole("button", { name: "Version history" }).click();
  await expect(page.getByRole("region", { name: "Version history" })).toBeVisible();
});

test("favorites filter reflects real document state", async ({ page }) => {
  await page.goto("/app/workspace");
  await page.getByLabel("Document title").fill("Favorite doc");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Add favorite" }).first().click();
  await page.getByRole("button", { name: "Favorites" }).click();
  await expect(page.getByRole("link", { name: "Favorite doc" })).toBeVisible();
});

test("privacy firewall scans a real document and previews transmission policy", async ({ page }) => {
  await openSensitiveDocument(page);
  await page.getByRole("link", { name: "Privacy Firewall" }).click();
  await expect(page.getByLabel("Document to scan")).toBeVisible();
  await page.getByLabel("Document to scan").selectOption({ label: "Vendor review" });
  await expect(page.getByRole("button", { name: "Run local scan" })).toBeEnabled();
  await page.getByRole("button", { name: "Run local scan" }).click();
  await expect(page.getByText(/Deterministic scan complete/)).toBeVisible();
  await page.getByRole("radio", { name: /Strict Local/ }).check();
  await expect(page.getByText(/Local-only execution permitted/)).toBeVisible();
  await page.getByRole("button", { name: "Build sanitized preview" }).click();
  await expect(page.getByTestId("privacy-before-after")).toBeVisible();
});

test("inspector hybrid lab records an observed source", async ({ page }) => {
  await page.goto("/app/inspector");
  await expect(page.getByRole("heading", { name: "Hybrid Inference Lab" })).toBeVisible();
  await page.getByLabel("Lab prompt").fill("Explain in one sentence why local inference protects privacy.");
  await page.getByLabel("This text is not confidential").check();
  await page.getByRole("button", { name: "only_on_device" }).click();
  await expect(page.getByRole("cell", { name: "ON_DEVICE" }).first()).toBeVisible({ timeout: 30_000 });
});

test("assistant explains risks from local rules without an AI call", async ({ page }) => {
  await openSensitiveDocument(page);
  await page.getByRole("button", { name: "Scan locally" }).click();
  await page.getByText("Workspace assistant (local rules only)").click();
  await page.getByRole("button", { name: "Explain detected risks" }).click();
  await expect(page.getByText(/Local rule-based review \(no AI call\)/)).toBeVisible();
});

test("archive state moves a document to the Archived library", async ({ page }) => {
  await page.goto("/app/workspace");
  await page.getByLabel("Document title").fill("Old contract");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Archive Old contract" }).click();
  await page.getByRole("button", { name: "Archived" }).click();
  await expect(page.getByRole("link", { name: "Old contract" })).toBeVisible();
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
