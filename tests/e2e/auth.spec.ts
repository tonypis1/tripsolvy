import { expect, test, type Page } from "@playwright/test";

// The stub sign-in is a client form: a click before hydration would submit natively
// (no cookie). The language switcher's links carry data-ready once hydrated, and the
// submit button stays disabled until the form is mounted.
async function waitForHydration(page: Page) {
  await expect(page.locator("a[data-ready]").first()).toBeAttached();
}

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
    await waitForHydration(page);
    await page.getByLabel(/Identificativo di prova/i).fill("e2e_user_it");
    await page.getByRole("button", { name: /Accedi/i }).click();
    await expect(page).toHaveURL(/\/it\/app$/);
    // The gate streams in after the first database access, which is slow on a cold
    // local PGlite while other workers load the server.
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15_000,
    });
  });

  test("/en/app has noindex", async ({ page }) => {
    await page.goto("/en/sign-in");
    await waitForHydration(page);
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
