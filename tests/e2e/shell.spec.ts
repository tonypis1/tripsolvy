import { expect, test, type Page } from "@playwright/test";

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

// The switcher's links carry data-ready once hydrated (the client copy has
// replaced the server fallback); clicking before that races hydration.
async function waitForSwitcher(page: Page) {
  const nav = page.getByRole("navigation", { name: "Language" });
  await expect(nav.locator("a[data-ready]").first()).toBeAttached();
  return nav;
}

test("language switch keeps the current path", async ({ page }) => {
  await page.goto("/en/pricing");
  const nav = await waitForSwitcher(page);
  await nav.getByRole("link", { name: "Italiano" }).click();
  await expect(page).toHaveURL(/\/it\/pricing$/, { timeout: 10_000 });
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
});

test("language switch keeps the query string and marks the current language", async ({
  page,
}) => {
  await page.goto("/en/pricing?token=abc123");
  const nav = await waitForSwitcher(page);
  await expect(nav.getByRole("link", { name: "English" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const it = nav.getByRole("link", { name: "Italiano" });
  await expect(it).toHaveAttribute("href", "/it/pricing?token=abc123");
  await it.click();
  await expect(page).toHaveURL(/\/it\/pricing\?token=abc123$/, {
    timeout: 10_000,
  });
});

test("server HTML of the 404 has correct language links", async ({
  request,
}) => {
  const html = await (await request.get("/en/does-not-exist")).text();
  expect(html).toContain('href="/it/does-not-exist"');
  expect(html).toContain('href="/en/does-not-exist"');
});

test("server HTML of a page has correct language links", async ({
  request,
}) => {
  const html = await (await request.get("/en/pricing")).text();
  expect(html).toContain('href="/it/pricing"');
});

test("footer shows the support address and the shell controls", async ({
  page,
}) => {
  await page.goto("/en");
  const footer = page.getByRole("contentinfo");
  await expect(
    footer.getByRole("link", { name: "infots@tripsolvy.com" }),
  ).toBeVisible();
  await expect(footer.getByRole("group", { name: "Theme" })).toBeVisible();
});

test("footer renders the cookie settings button but no legal link before those pages exist", async ({
  page,
}) => {
  // FOOTER_LEGAL_LINKS lists the cookie settings button (Task 12) and no legal
  // page links until those pages ship (Task 13), so nothing 404s.
  await page.goto("/en");
  const footer = page.getByRole("contentinfo");
  const legal = footer.getByRole("navigation", { name: "Legal" });
  await expect(legal).toBeVisible();
  await expect(
    legal.getByRole("button", { name: "Cookie settings" }),
  ).toBeVisible();
  await expect(footer.locator('a[href$="/privacy"]')).toHaveCount(0);
  await expect(footer.locator('a[href$="/terms"]')).toHaveCount(0);
  await expect(footer.locator('a[href$="/cookies"]')).toHaveCount(0);
  await expect(footer.locator("[data-consent-open]")).toHaveCount(1);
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

test("header CTA stays on one line at 360px in both locales", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const locale of ["en", "it"]) {
    await page.goto(`/${locale}`);
    const cta = page
      .getByRole("banner")
      .getByRole("link", { name: /waitlist|attesa/ });
    const box = await cta.boundingBox();
    // One text line (14 px font) plus padding fits well under 56 px.
    expect(box?.height ?? 999, locale).toBeLessThan(56);
    expect(box?.x ?? -1, locale).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 999), locale).toBeLessThanOrEqual(
      360,
    );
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
