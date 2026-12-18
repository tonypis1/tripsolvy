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
  "/it/app",
  "/en/app/now",
  "/en/app/check",
  "/it/app/pass",
  "/it/app/history",
  "/it/how-we-calculate",
  "/it/invite",
  "/en/invite/start",
  "/it/offline",
  "/it/app/account",
];
// The app needs a session: the auth stub treats this cookie as a signed-in user.
// "/en/app" is the home of a user whose invite is redeemed; "/it/app" is the
// "beta is closed" screen of a user without one ("/it/invite" is the same screen
// for an invite link that does not open; "/en/invite/start" is where a valid link
// lands; "/en/app/now" is the Now form, "/en/app/check" the Check form,
// "/it/app/pass" the passes and purchases page and "/it/app/history" the (empty)
// history of an invited user; "/it/app/account" is the account page of an invited
// user). The shared verdict page /{locale}/s/{id} needs a real verdict: it is audited
// in share.spec.ts.
const INVITED_PATHS = new Set([
  "/en/app",
  "/en/app/now",
  "/en/app/check",
  "/it/app/pass",
  "/it/app/history",
  "/it/app/account",
]);
const SIGNED_IN_PATHS = new Set(["/it/app", ...INVITED_PATHS]);

let users = 0;

async function signInIfNeeded(
  context: BrowserContext,
  baseURL: string,
  path: string,
) {
  if (!SIGNED_IN_PATHS.has(path)) return;
  users += 1;
  await context.addCookies([
    {
      name: "ts_test_user",
      value: `a11y_${process.pid}_${Date.now()}_${users}`,
      url: baseURL,
    },
  ]);
  if (!INVITED_PATHS.has(path)) return;
  // A fresh invite (stub-only endpoint), opened from its own client IP: the link
  // sets ts_invite and sends a signed-in user to the app, whose layout redeems it.
  const created = await context.request.post("/api/test/invites");
  const { code } = (await created.json()) as { code: string };
  const octet = () => Math.floor(Math.random() * 254) + 1;
  await context.request.get(`/en/invite/${code}`, {
    headers: { "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}` },
    maxRedirects: 0,
  });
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
