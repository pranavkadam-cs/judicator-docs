import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

async function login(page: Page, email: string, password: string) {
  await page.addInitScript(() => {
    (window as any).__vigilDebugErrors = [];
    window.addEventListener("error", event => (window as any).__vigilDebugErrors.push(event.message));
    window.addEventListener("unhandledrejection", event => (window as any).__vigilDebugErrors.push(String(event.reason)));
  });
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Authorize session" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Command Overview" })).toBeVisible();
}

test("admin signs in, receives HttpOnly session, and sees permitted case files", async ({ page }) => {
  const networkEvents: string[] = [];
  page.on("response", (res) => {
    const type = res.request().resourceType();
    if ((type === "fetch" || type === "xhr") && networkEvents.length < 35) {
      networkEvents.push(`${res.status()} ${new URL(res.url()).pathname}`);
    }
  });
  page.on("requestfailed", req => networkEvents.push(`FAILED ${new URL(req.url()).pathname} ${req.failure()?.errorText}`));
  page.on("console", msg => {
    if (msg.type() === "error" && networkEvents.length < 50) {
      networkEvents.push(`CONSOLE ${msg.text().slice(0, 350)}`);
    }
  });
  await login(page, "admin@vigil.os", "admin123");
  const cookie = (await page.context().cookies()).find(c => c.name === "vigil_session");
  expect(cookie, "server login must create a session cookie").toBeDefined();
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  await page.goto("/cases");
  const title = page.getByRole("heading", { name: /Operation Silver Spoke/i });
  try {
    await expect(title).toBeVisible();
    // Verify session persistence across a full browser reload.
    await page.reload();
    await expect(page).toHaveURL(/\/cases\/?$/);
    await expect(page.getByRole("heading", { name: /Operation Silver Spoke/i })).toBeVisible();
  } catch (error) {
    const snapshot = await page.locator("body").innerText();
    const url = page.url();
    const consoleErrors = await page.evaluate(() =>
      (window as any).__vigilDebugErrors ?? []);
    throw new Error(`Admin case not visible at ${url}. Network: ${networkEvents.join(" | ")} Body: ${snapshot.slice(0, 3000)} Console: ${JSON.stringify(consoleErrors)}. Cause: ${String(error)}`);
  }
});

test("viewer is denied confidential dossier metadata", async ({ page }) => {
  await login(page, "viewer@vigil.os", "viewer123");
  await page.goto("/cases");
  await expect(page).toHaveURL(/\/cases\/?$/);
  await expect(page.getByRole("heading", { name: "Case Dossier Registry" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Operation Silver Spoke/i })).toHaveCount(0);
  await page.goto("/documents");
  try {
    await expect(page.getByRole("heading", { name: "Sealed Document Registry" })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/documents\/?$/);
    await expect(page.getByRole("heading", { name: "Sealed Document Registry" })).toBeVisible();
  } catch (error) {
    const body = await page.locator("body").innerText();
    throw new Error("Viewer registry not displayed. URL: " + page.url() + " Body: " + body.slice(0, 2000) + " Cause: " + String(error));
  }
});


test("verified document downloads the original bytes to the browser", async ({ page }) => {
  await login(page, "admin@vigil.os", "admin123");
  await page.goto("/documents");
  await expect(page.getByRole("heading", { name: "Sealed Document Registry" })).toBeVisible();
  await page.getByRole("link", { name: "Detail", exact: true }).first().click();
  const digestElement = page.getByText(/^[a-f0-9]{64}$/i).first();
  await expect(digestElement).toBeVisible();
  const expectedHash = (await digestElement.innerText()).trim().toLowerCase();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download & Verify File", exact: true }).click();
  const download = await downloadPromise;
  expect(await download.failure()).toBeNull();
  const filePath = await download.path();
  expect(filePath).toBeTruthy();
  const bytes = await readFile(filePath!);
  expect(bytes.length).toBeGreaterThan(0);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(expectedHash);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
});
