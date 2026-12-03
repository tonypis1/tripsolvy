import { expect, test } from "@playwright/test";

test("/en renders English home", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("h1")).toContainText("coming soon");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("/it renders Italian home", async ({ page }) => {
  await page.goto("/it");
  await expect(page.locator("h1")).toContainText("in arrivo");
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
});

test.describe("locale negotiation", () => {
  test.describe("italian browser", () => {
    test.use({ locale: "it-IT" });
    test("/ redirects to /it", async ({ page }) => {
      await page.goto("/");
      expect(page.url()).toMatch(/\/it$/);
    });
  });

  test.describe("unsupported browser language", () => {
    test.use({ locale: "ja" });
    test("/ falls back to /en", async ({ page }) => {
      await page.goto("/");
      expect(page.url()).toMatch(/\/en$/);
    });
  });
});

test("/de is a 404", async ({ page }) => {
  const response = await page.goto("/de");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("Page not found")).toBeVisible();
});
