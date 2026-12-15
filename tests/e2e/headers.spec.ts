import { expect, test, type Page } from "@playwright/test";

// Task 23: every page and route sends the security headers, and the pages the beta
// uses most run without a single Content-Security-Policy violation.

const PATHS = ["/en", "/it/pricing", "/en/sign-in", "/api/health", "/sw.js"];

test.describe("security headers", () => {
  for (const path of PATHS) {
    test(`${path} sends them`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      const headers = response.headers();
      expect(headers["strict-transport-security"]).toContain("max-age=");
      expect(headers["referrer-policy"]).toBe(
        "strict-origin-when-cross-origin",
      );
      expect(headers["permissions-policy"]).toBe(
        "geolocation=(self), camera=(self), microphone=()",
      );
      expect(headers["x-content-type-options"]).toBe("nosniff");
      expect(headers["content-security-policy"]).toContain(
        "frame-ancestors 'none'",
      );
    });
  }
});

/** Collects CSP violations, both as page events and as console reports. */
async function watchCsp(page: Page) {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(
        `Content Security Policy violation: ${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}:${event.columnNumber} ${event.sample} @ ${location.pathname}`,
      );
    });
  });
  return violations;
}

test.describe("no CSP violations", () => {
  test.describe.configure({ timeout: 60_000 });

  test("/en, /en/app and /en/app/check", async ({ page, baseURL }) => {
    const violations = await watchCsp(page);
    await page.goto("/en");
    await expect(page.locator("a[data-ready]").first()).toBeAttached();

    const octet = () => Math.floor(Math.random() * 254) + 1;
    await page.setExtraHTTPHeaders({
      "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
    });
    await page.context().addCookies([
      {
        name: "ts_test_user",
        value: `e2e_headers_${process.pid}_${Date.now()}`,
        url: baseURL!,
      },
    ]);
    const created = await page.request.post("/api/test/invites");
    const { code } = (await created.json()) as { code: string };
    await page.goto(`/en/invite/${code}`);
    await expect(page).toHaveURL(/\/en\/app$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15_000,
    });

    await page.goto("/en/app/check");
    await expect(page.locator("a[data-ready]").first()).toBeAttached();
    await page.waitForTimeout(500);
    expect(violations).toEqual([]);
  });
});
