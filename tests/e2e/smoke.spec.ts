import { test, expect } from "@playwright/test";

test.describe("SocialPilot AI E2E Smoke", () => {
  test("redirects unauthenticated visitors to login and displays demo helper", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: /SocialPilot AI/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Use Demo Credentials/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Create an account/i })).toBeVisible();
  });

  test("register page validates and shows workspace fields", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByLabel(/Full Name/i)).toBeVisible();
    await expect(page.getByLabel(/Work Email/i)).toBeVisible();
    await expect(page.getByLabel(/Business Name/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Create Workspace/i })).toBeVisible();
  });
});
