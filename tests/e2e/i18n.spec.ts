import { expect, test } from "@playwright/test";

test("/en renders English home", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("h1")).toContainText("What now?");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle(/solved/);
});

test("/it renders Italian home", async ({ page }) => {
  await page.goto("/it");
  await expect(page.locator("h1")).toContainText("E adesso?");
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

// After a client navigation the other language's tree stays mounted but hidden, with its own
// Clerk provider: the sign-up steps then hang (tests/unit/clerk-provider.test.ts).
for (const { name, start, via, to, reloads } of [
  {
    name: "reloads on an app-facing page",
    start: "/it/sign-in",
    via: null,
    to: /\/en\/sign-in$/,
    reloads: true,
  },
  {
    name: "reloads on a public page reached from an app-facing one",
    start: "/it/sign-in",
    via: "/it/privacy",
    to: /\/en\/privacy$/,
    reloads: true,
  },
  {
    name: "does not reload on the public site",
    start: "/it/pricing",
    via: null,
    to: /\/en\/pricing$/,
    reloads: false,
  },
]) {
  test(`switching language ${name}`, async ({ page }) => {
    const sameDocument = () =>
      page.evaluate(() => "__sameDocument" in window).catch(() => null);
    await page.goto(start);
    const footer = page.locator("footer:visible");
    const english = footer
      .getByRole("link", { name: "English" })
      .and(page.locator("[data-ready]"));
    await expect(english).toBeVisible();
    await page.evaluate(() => Object.assign(window, { __sameDocument: true }));
    if (via) {
      await footer.locator(`a[href="${via}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${via}$`));
      expect(await sameDocument()).toBe(true);
    }
    await english.click();
    await expect(page).toHaveURL(to);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect.poll(sameDocument).toBe(!reloads);
  });
}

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
  // The proxy redirects /nope to /en/nope, which renders the root global-not-found page.
  const response = await request.get("/nope");
  expect(response.url()).toMatch(/\/en\/nope$/);
  expect(response.status()).toBe(404);
});

test("404 pages have a localized title in the raw server HTML", async ({
  request,
}) => {
  const en = await request.get("/en/xyz");
  expect(en.status()).toBe(404);
  expect(await en.text()).toMatch(/<title>Page not found — [^<]+<\/title>/);

  const it = await request.get("/it/xyz");
  expect(it.status()).toBe(404);
  const html = await it.text();
  expect(html).toMatch(/<title>Pagina non trovata — [^<]+<\/title>/);
  expect(html).toMatch(/<html[^>]*lang="it"/);
});
