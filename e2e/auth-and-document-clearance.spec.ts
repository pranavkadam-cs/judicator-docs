import { test, expect, type Page } from "@playwright/test";

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Authorize session" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Command Overview" })).toBeVisible();
}

test("admin signs in, receives HttpOnly session, and sees permitted case files", async ({ page }) => {
  await login(page, "admin@vigil.os", "admin123");
  const cookie = (await page.context().cookies()).find(c => c.name === "vigil_session");
  expect(cookie, "server login must create a session cookie").toBeDefined();
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  await page.goto("/cases");
  await expect(page.getByRole("heading", { name: /Operation Silver Spoke/i })).toBeVisible();
});

test("viewer is denied confidential dossier metadata", async ({ page }) => {
  await login(page, "viewer@vigil.os", "viewer123");
  await page.goto("/cases");
  await expect(page.getByRole("heading", { name: /Operation Silver Spoke/i })).toHaveCount(0);
  await page.goto("/documents");
  await expect(page.getByRole("heading", { name: "Sealed Document Registry" })).toBeVisible();
});
