import { expect, test } from "@playwright/test";

const DARK_BG = "rgb(15, 20, 32)"; // #0F1420
const LIGHT_BG = "rgb(251, 247, 241)"; // #FBF7F1

// The toggle works only once hydrated; the language switcher's links carry
// data-ready after hydration (see shell.spec.ts), so wait for them first.
const waitForHydration = (page: import("@playwright/test").Page) =>
  expect(page.locator("a[data-ready]").first()).toBeAttached();

const htmlBackground = (page: import("@playwright/test").Page) =>
  page.evaluate(
    () => getComputedStyle(document.documentElement).backgroundColor,
  );

test.describe("system light", () => {
  test.use({ colorScheme: "light" });

  test("follows the OS light preference", async ({ page }) => {
    await page.goto("/en");
    expect(await htmlBackground(page)).toBe(LIGHT_BG);
  });

  test("toggling to dark persists across reload, already on first paint", async ({
    page,
  }) => {
    await page.goto("/en");
    await waitForHydration(page);
    await page.getByRole("button", { name: "Dark" }).click();
    expect(await htmlBackground(page)).toBe(DARK_BG);
    expect(await page.evaluate(() => localStorage.getItem("ts_theme"))).toBe(
      "dark",
    );

    // Capture the background at the first inline-script moment, before paint.
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        (window as unknown as { __bg: string }).__bg = getComputedStyle(
          document.documentElement,
        ).backgroundColor;
      });
    });
    await page.reload();
    expect(
      await page.evaluate(() => (window as unknown as { __bg: string }).__bg),
    ).toBe(DARK_BG);
    expect(await htmlBackground(page)).toBe(DARK_BG);
  });
});

test.describe("system dark", () => {
  test.use({ colorScheme: "dark" });

  test("defaults to dark and the Light choice persists", async ({ page }) => {
    await page.goto("/it");
    expect(await htmlBackground(page)).toBe(DARK_BG);
    await waitForHydration(page);
    await page.getByRole("button", { name: "Chiaro" }).click();
    await page.reload();
    expect(await htmlBackground(page)).toBe(LIGHT_BG);
  });

  test("the 404 page uses the same theme script", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ts_theme", "light"));
    await page.goto("/en/does-not-exist");
    expect(await htmlBackground(page)).toBe(LIGHT_BG);
  });
});

test("Tailwind utilities beat the base heading rule", async ({ page }) => {
  // The base layer sets h1-h3 to 700; the landing h1 uses font-extrabold (800).
  await page.goto("/en");
  const weight = await page
    .locator("h1")
    .evaluate((el) => getComputedStyle(el).fontWeight);
  expect(weight).toBe("800");
});
