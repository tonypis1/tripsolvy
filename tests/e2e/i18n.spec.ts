import { expect, test } from "@playwright/test";

test("/en renders English home", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("h1")).toContainText("coming soon");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle(/solved/);
});

test("/it renders Italian home", async ({ page }) => {
  await page.goto("/it");
  await expect(page.locator("h1")).toContainText("in arrivo");
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page).toHaveTitle(/risolti/);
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

test("unknown API path is a JSON 404 on the first request", async ({
  request,
}) => {
  const response = await request.get("/api/nope");
  expect(response.status()).toBe(404);
  expect(await response.json()).toEqual({ error: "not_found" });
});

test("unknown non-API path is a 404 on the first request", async ({
  request,
}) => {
  // The proxy redirects /nope to /en/nope, which renders the locale not-found.
  const response = await request.get("/nope");
  expect(response.url()).toMatch(/\/en\/nope$/);
  expect(response.status()).toBe(404);
});
