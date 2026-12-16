import { expect, test } from "@playwright/test";

const SLUGS = ["privacy", "terms", "cookies"] as const;

const DRAFT = {
  en: "Draft — under legal review",
  it: "Bozza — in revisione legale",
} as const;

// The beta texts are waiting for the lawyer (LEGAL.reviewedByLawyer is false), so
// every legal page carries the draft banner. These pages are static and must be
// complete without JavaScript.
test.describe("legal pages without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  for (const locale of ["en", "it"] as const) {
    for (const slug of SLUGS) {
      test(`/${locale}/${slug} renders with the draft banner`, async ({
        page,
      }) => {
        const response = await page.goto(`/${locale}/${slug}`);
        expect(response?.status()).toBe(200);
        await expect(page.getByText(DRAFT[locale])).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(
          page.locator("main h2").first(),
          "the document body is in the server HTML",
        ).toBeVisible();
        await expect(page.locator("main")).toContainText(
          "infots@tripsolvy.com",
        );
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          "href",
          new RegExp(`/${locale}/${slug}$`),
        );
      });
    }
  }
});

test("NEXT_LOCALE is set for 1 year on a page in another language than the browser's", async ({
  page,
  context,
}) => {
  await page.setExtraHTTPHeaders({ "accept-language": "en-US,en;q=0.9" });
  await page.goto("/it/cookies");
  const cookie = (await context.cookies()).find(
    (c) => c.name === "NEXT_LOCALE",
  );
  expect(cookie?.value).toBe("it");
  const days = ((cookie?.expires ?? 0) - Date.now() / 1000) / 86_400;
  expect(days).toBeGreaterThan(364);
  expect(days).toBeLessThan(366);
});

test("footer links to the three legal pages", async ({ page }) => {
  await page.goto("/it");
  const legal = page
    .getByRole("contentinfo")
    .getByRole("navigation", { name: "Note legali" });
  for (const slug of SLUGS) {
    await expect(legal.locator(`a[href="/it/${slug}"]`)).toHaveCount(1);
  }
});

test("waitlist form privacy link points to the privacy notice", async ({
  page,
}) => {
  await page.goto("/en#waitlist");
  await expect(
    page.locator('#waitlist a[href="/en/privacy"]').first(),
  ).toBeVisible();
});

test("legal pages have no horizontal overflow at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/en/privacy", "/it/cookies", "/it/terms"]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
