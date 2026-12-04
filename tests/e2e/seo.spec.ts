import { expect, test } from "@playwright/test";

test("/it has hreflang alternates, canonical and Organization JSON-LD", async ({
  page,
}) => {
  await page.goto("/it");
  await expect(
    page.locator('link[rel="alternate"][hreflang="en"]'),
  ).toHaveAttribute("href", /\/en$/);
  await expect(
    page.locator('link[rel="alternate"][hreflang="it"]'),
  ).toHaveAttribute("href", /\/it$/);
  await expect(
    page.locator('link[rel="alternate"][hreflang="x-default"]'),
  ).toHaveAttribute("href", /\/en$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/it$/,
  );

  const blocks = await page
    .locator('script[type="application/ld+json"]')
    .allTextContents();
  const parsed = blocks.map((block) => JSON.parse(block));
  const org = parsed.find((entry) => entry["@type"] === "Organization");
  expect(org?.email).toBe("infots@tripsolvy.com");
  expect(parsed.some((entry) => entry["@type"] === "WebSite")).toBe(true);
});

for (const locale of ["en", "it"]) {
  test(`/${locale} og:image responds 200 image/png`, async ({
    page,
    request,
  }) => {
    await page.goto(`/${locale}`);
    const og = page.locator('meta[property="og:image"]');
    await expect(og).toHaveCount(1);
    await expect(
      page.locator('meta[property="og:image:width"]'),
    ).toHaveAttribute("content", "1200");
    await expect(
      page.locator('meta[property="og:image:height"]'),
    ).toHaveAttribute("content", "630");
    const content = await og.getAttribute("content");
    expect(content).toContain(`/${locale}/opengraph-image`);
    const url = new URL(content ?? "");
    const response = await request.get(url.pathname + url.search);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("image/png");
  });
}

test("pricing and faq have their own canonical", async ({ page }) => {
  await page.goto("/en/pricing");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/en\/pricing$/,
  );
  await page.goto("/it/faq");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/it\/faq$/,
  );
});

test("robots.txt and sitemap.xml bypass locale routing", async ({
  request,
}) => {
  const robots = await request.get("/robots.txt", { maxRedirects: 0 });
  expect(robots.status()).toBe(200);
  // Local and preview builds must not be indexable.
  expect(await robots.text()).toContain("Disallow: /");

  const sitemap = await request.get("/sitemap.xml", { maxRedirects: 0 });
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()["content-type"]).toContain("xml");
  const xml = await sitemap.text();
  expect(xml).toContain("/en/pricing");
  expect(xml).toContain("/it/faq");
});

test("the 404 page is not indexable", async ({ request }) => {
  const response = await request.get("/en/de");
  expect(response.status()).toBe(404);
  expect(await response.text()).toMatch(/<meta name="robots" content="noindex/);
});
