import { expect, test } from "@playwright/test";

test("first Tab focuses the skip link and Enter moves focus to main", async ({
  page,
}) => {
  await page.goto("/en");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
});

test("language switch keeps the current path", async ({ page }) => {
  await page.goto("/en/pricing");
  await page
    .getByRole("navigation", { name: "Language" })
    .getByRole("link", { name: "Italiano" })
    .click();
  await expect(page).toHaveURL(/\/it\/pricing$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
});

test("footer shows the support address and the shell controls", async ({
  page,
}) => {
  await page.goto("/en");
  const footer = page.getByRole("contentinfo");
  await expect(
    footer.getByRole("link", { name: "infots@tripsolvy.com" }),
  ).toBeVisible();
  await expect(
    footer.getByRole("button", { name: "Cookie settings" }),
  ).toHaveAttribute("data-consent-open", "");
  await expect(footer.getByRole("group", { name: "Theme" })).toBeVisible();
});

test("header and footer also appear on the 404 page", async ({ page }) => {
  await page.goto("/en/does-not-exist");
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
  await expect(page.locator("main")).toContainText("Page not found");
});

test("no horizontal overflow at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/en", "/it", "/en/pricing", "/en/does-not-exist"]) {
    await page.goto(path);
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(width, path).toBeLessThanOrEqual(360);
  }
});

test("header CTA has an accessible name in both locales", async ({ page }) => {
  await page.goto("/en");
  const en = page
    .getByRole("banner")
    .getByRole("link", { name: "Join the waitlist" });
  await expect(en).toHaveAttribute("href", "/en#waitlist");
  await page.goto("/it");
  const it = page
    .getByRole("banner")
    .getByRole("link", { name: "Iscriviti alla lista d'attesa" });
  await expect(it).toHaveAttribute("href", "/it#waitlist");
});

test("theme buttons are at least 44px tall", async ({ page }) => {
  await page.goto("/en");
  const box = await page.getByRole("button", { name: "Dark" }).boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
});
