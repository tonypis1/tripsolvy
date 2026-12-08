import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

// WCAG 2.2 A/AA, audited on a fresh visit (consent banner visible, so the
// banner itself is covered) and after a consent choice, in both themes.
const PATHS = [
  "/en",
  "/it",
  "/en/pricing",
  "/it/faq",
  "/en/privacy",
  "/en/sign-in",
  "/it/sign-up",
  "/en/app",
];
// The app needs a session: the auth stub treats this cookie as a signed-in user.
const SIGNED_IN_PATHS = new Set(["/en/app"]);

async function signInIfNeeded(
  context: BrowserContext,
  baseURL: string,
  path: string,
) {
  if (!SIGNED_IN_PATHS.has(path)) return;
  await context.addCookies([
    { name: "ts_test_user", value: "a11y_user", url: baseURL },
  ]);
}
const THEMES = ["dark", "light"] as const;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function audit(page: Page, theme: string) {
  // Guard against auditing the wrong theme.
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  // The language switcher's links carry data-ready once hydrated.
  await expect(page.locator("a[data-ready]").first()).toBeAttached();
  // Let the one-time hero entrance animation finish so contrast is measured
  // on settled colours.
  await page.waitForTimeout(1_200);
  return new AxeBuilder({ page }).withTags(TAGS).analyze();
}

for (const theme of THEMES) {
  test.describe(`axe, ${theme} theme`, () => {
    test.use({ colorScheme: theme });

    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => {
        try {
          localStorage.setItem("ts_theme", t);
        } catch {
          // storage unavailable: the OS preference (colorScheme) applies
        }
      }, theme);
    });

    for (const path of PATHS) {
      test(`${path} with the consent banner`, async ({
        page,
        context,
        baseURL,
      }) => {
        await signInIfNeeded(context, baseURL!, path);
        await page.goto(path);
        await expect(page.locator("[data-consent-banner]")).toBeVisible();
        const results = await audit(page, theme);
        expect(results.violations).toEqual([]);
      });

      test(`${path} after a consent choice`, async ({
        page,
        context,
        baseURL,
      }) => {
        await signInIfNeeded(context, baseURL!, path);
        const decidedAt = new Date().toISOString();
        await context.addCookies([
          {
            name: "ts_consent",
            value: encodeURIComponent(
              JSON.stringify({ v: 1, analytics: false, decidedAt }),
            ),
            url: baseURL!,
          },
        ]);
        await page.goto(path);
        await expect(page.locator("[data-consent-banner]")).toHaveCount(0);
        const results = await audit(page, theme);
        expect(results.violations).toEqual([]);
      });
    }
  });
}
