import { expect, test } from "@playwright/test";

// The e2e server runs with BETA_APP_ENABLED=true and the auth stub (no Clerk keys).
// The flag-off 404 is covered by tests/unit/app-enabled.test.ts.
test.describe("auth (stub)", () => {
  test("/en/app without a session redirects to /en/sign-in", async ({
    page,
  }) => {
    await page.goto("/en/app");
    await expect(page).toHaveURL(/\/en\/sign-in$/);
  });

  test("stub sign-in on /it/sign-in lands on /it/app", async ({ page }) => {
    await page.goto("/it/sign-in");
    await page.getByLabel(/Identificativo di prova/i).fill("e2e_user_it");
    await page.getByRole("button", { name: /Accedi/i }).click();
    await expect(page).toHaveURL(/\/it\/app$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("/en/app has noindex", async ({ page }) => {
    await page.goto("/en/sign-in");
    await page.getByLabel(/Test identifier/i).fill("e2e_user_en");
    await page.getByRole("button", { name: /Sign in/i }).click();
    await expect(page).toHaveURL(/\/en\/app$/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
  });

  test("sign-in and sign-up pages have noindex", async ({ page }) => {
    for (const path of ["/en/sign-in", "/en/sign-up"]) {
      await page.goto(path);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        /noindex/,
      );
    }
  });
});
