import { gunzipSync } from "node:zlib";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import en from "../../messages/en.json";
import it_ from "../../messages/it.json";

// playwright.config.ts sets NEXT_PUBLIC_POSTHOG_KEY=phc_e2e_test so the PostHog
// code paths run. Every request to a PostHog host is intercepted here, counted
// and answered locally: the tests never reach the real network.

const POSTHOG = /^https:\/\/[^/]*posthog\.com\//;

type Capture = { count: number; bodies: string[]; urls: string[] };

// Event payloads may be gzip-compressed or base64 form-encoded depending on the
// SDK's transport; decode all of them to plain text.
function decodeBody(buffer: Buffer | null): string {
  if (!buffer || buffer.length === 0) return "";
  if (buffer[0] === 0x1f && buffer[1] === 0x8b) {
    return gunzipSync(buffer).toString("utf8");
  }
  const text = buffer.toString("utf8");
  if (text.startsWith("data=")) {
    const data = decodeURIComponent(text.slice(5).split("&")[0] ?? "");
    return Buffer.from(data, "base64").toString("utf8");
  }
  return text;
}

async function interceptPostHog(context: BrowserContext): Promise<Capture> {
  const capture: Capture = { count: 0, bodies: [], urls: [] };
  await context.route(POSTHOG, async (route) => {
    capture.count += 1;
    capture.urls.push(route.request().url());
    capture.bodies.push(decodeBody(route.request().postDataBuffer()));
    const url = route.request().url();
    if (url.endsWith(".js") || url.includes(".js?")) {
      await route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: "",
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "{}",
      });
    }
  });
  // PostHog drops events from automated browsers (navigator.webdriver and a
  // headless brand). Hide both in the test browser only, so the real capture
  // path is exercised without a test-only flag in the app.
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", {
      get: () => false,
    });
    // Headless Chromium also reports a "HeadlessChrome" brand here.
    Object.defineProperty(Navigator.prototype, "userAgentData", {
      get: () => undefined,
    });
  });
  return capture;
}

// The language switcher's links carry data-ready once hydrated.
async function waitForHydration(page: Page) {
  await expect(page.locator("a[data-ready]").first()).toBeAttached();
}

const banner = (page: Page) =>
  page.getByRole("region", {
    name: new RegExp(
      `^(${en.Consent.bannerLabel}|${it_.Consent.bannerLabel})$`,
    ),
  });

test.describe("consent banner", () => {
  test("first visit: equal Reject/Accept, and no PostHog before a choice", async ({
    page,
    context,
  }) => {
    const ph = await interceptPostHog(context);
    await page.goto("/en");
    await waitForHydration(page);

    const region = banner(page);
    await expect(region).toBeVisible();
    const reject = region.getByRole("button", { name: en.Consent.reject });
    const accept = region.getByRole("button", { name: en.Consent.accept });
    await expect(reject).toBeVisible();
    await expect(accept).toBeVisible();
    await expect(
      region.getByRole("button", { name: en.Consent.settings }),
    ).toBeVisible();

    const metrics = (el: HTMLElement) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        padding: s.padding,
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    };
    expect(await reject.evaluate(metrics)).toEqual(
      await accept.evaluate(metrics),
    );

    // Escape does not dismiss the banner without a choice.
    await accept.focus();
    await page.keyboard.press("Escape");
    await expect(region).toBeVisible();

    await page.waitForTimeout(1_000);
    expect(ph.count).toBe(0);
  });

  test("Reject: banner gone after reload, still no PostHog", async ({
    page,
    context,
  }) => {
    const ph = await interceptPostHog(context);
    await page.goto("/en");
    await waitForHydration(page);
    await banner(page).getByRole("button", { name: en.Consent.reject }).click();
    await expect(banner(page)).toHaveCount(0);

    const cookie = (await context.cookies()).find(
      (c) => c.name === "ts_consent",
    );
    expect(cookie?.path).toBe("/");
    expect(cookie?.sameSite).toBe("Lax");
    // About six months.
    const days = ((cookie?.expires ?? 0) * 1000 - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(180);
    expect(days).toBeLessThan(183);

    await page.reload();
    await waitForHydration(page);
    await page.waitForTimeout(1_000);
    await expect(banner(page)).toHaveCount(0);
    expect(ph.count).toBe(0);
  });

  test("Accept: PostHog loads and a waitlist sign-up is captured", async ({
    page,
    context,
  }, testInfo) => {
    const ph = await interceptPostHog(context);
    const octet = () => Math.floor(Math.random() * 254) + 1;
    await page.setExtraHTTPHeaders({
      "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
    });
    await page.goto("/en");
    await waitForHydration(page);
    await banner(page).getByRole("button", { name: en.Consent.accept }).click();
    await expect(banner(page)).toHaveCount(0);
    // PostHog now loads (no /flags call): an event shows it is capturing.
    await page
      .locator("section[data-enter]")
      .getByRole("link", { name: en.Landing.hero.cta })
      .click();
    await expect
      .poll(() => ph.bodies.some((b) => b.includes("cta_clicked")), {
        timeout: 15_000,
      })
      .toBe(true);

    const address = `e2e-consent-${Date.now()}-${testInfo.project.name}@example.com`;
    const form = page.locator("#waitlist form");
    await form.getByLabel(en.Waitlist.form.email).fill(address);
    await form.getByLabel(en.Waitlist.form.city).selectOption("rome");
    await form.getByLabel(/Send me the confirmation email/).check();
    await form.getByRole("button", { name: en.Waitlist.form.submit }).click();
    await expect(page.locator("#waitlist").getByRole("status")).toContainText(
      /Check your inbox/,
      { timeout: 20_000 },
    );

    await expect
      .poll(() => ph.bodies.some((b) => b.includes("waitlist_submitted")), {
        timeout: 15_000,
      })
      .toBe(true);
    const body = ph.bodies.find((b) => b.includes("waitlist_submitted"))!;
    // Never the address or free text.
    expect(body).not.toContain(address);
    expect(body).not.toContain("example.com");
    expect(body).toContain('"has_city":true');
    expect(body).toContain('"has_party":false');

    // A later visit with consent stored: the landing's mount event is sent.
    await page.reload();
    await expect
      .poll(() => ph.bodies.some((b) => b.includes("landing_viewed")), {
        timeout: 15_000,
      })
      .toBe(true);
  });

  test("Settings from the banner, and the footer reopens them", async ({
    page,
    context,
  }) => {
    const ph = await interceptPostHog(context);
    await page.goto("/en");
    await waitForHydration(page);

    await banner(page)
      .getByRole("button", { name: en.Consent.settings })
      .click();
    const dialog = page.getByRole("dialog", { name: en.Consent.settingsTitle });
    await expect(dialog).toBeVisible();
    const analytics = dialog.getByRole("switch", {
      name: en.Consent.analyticsTitle,
    });
    await expect(analytics).not.toBeChecked();
    // Save with analytics off = a rejection.
    await dialog.getByRole("button", { name: en.Consent.save }).click();
    await expect(dialog).toBeHidden();
    await expect(banner(page)).toHaveCount(0);
    // The banner (and its Settings button) is gone: focus lands on <main>.
    await expect(page.locator("main")).toBeFocused();
    expect(ph.count).toBe(0);

    const opener = page
      .getByRole("contentinfo")
      .getByRole("button", { name: en.Footer.cookieSettings });
    await opener.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(":focus")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();

    await opener.click();
    await analytics.check();
    await dialog.getByRole("button", { name: en.Consent.save }).click();
    await expect(dialog).toBeHidden();
    // PostHog now loads (no /flags call): an event shows it is capturing.
    await page
      .locator("section[data-enter]")
      .getByRole("link", { name: en.Landing.hero.cta })
      .click();
    await expect
      .poll(() => ph.bodies.some((b) => b.includes("cta_clicked")), {
        timeout: 15_000,
      })
      .toBe(true);
  });

  test("withdrawing consent removes the PostHog identifier from the browser", async ({
    page,
    context,
  }) => {
    // /cookies promises this: after a withdrawal the ph_<key>_posthog cookie
    // and every ph_* local storage entry are gone. The tab-scoped session
    // storage entries (window id) stay until the tab closes, as /cookies says.
    const ph = await interceptPostHog(context);
    await page.goto("/en");
    await waitForHydration(page);
    await banner(page).getByRole("button", { name: en.Consent.accept }).click();
    await page
      .locator("section[data-enter]")
      .getByRole("link", { name: en.Landing.hero.cta })
      .click();
    await expect
      .poll(() => ph.bodies.some((b) => b.includes("cta_clicked")), {
        timeout: 15_000,
      })
      .toBe(true);
    const phCookies = async () =>
      (await context.cookies())
        .map((c) => c.name)
        .filter((name) => /^ph_.*_posthog$/.test(name));
    const phStorage = () =>
      page.evaluate(() =>
        Object.keys(localStorage).filter((key) => key.startsWith("ph_")),
      );
    await expect.poll(phCookies).not.toEqual([]);
    await expect.poll(phStorage).not.toEqual([]);

    await page
      .getByRole("contentinfo")
      .getByRole("button", { name: en.Footer.cookieSettings })
      .click();
    const dialog = page.getByRole("dialog", { name: en.Consent.settingsTitle });
    await dialog
      .getByRole("switch", { name: en.Consent.analyticsTitle })
      .uncheck();
    await dialog.getByRole("button", { name: en.Consent.save }).click();
    await expect(dialog).toBeHidden();

    await expect.poll(phCookies).toEqual([]);
    await expect.poll(phStorage).toEqual([]);
  });

  test("a confirmation token in the URL never reaches PostHog", async ({
    page,
    context,
  }) => {
    const ph = await interceptPostHog(context);
    const token = `tok${Date.now()}SECRETVALUE`;
    // A browser with no PostHog state opens an email link and accepts there.
    await page.goto(`/en/waitlist/confirm?token=${token}`);
    await waitForHydration(page);
    await banner(page).getByRole("button", { name: en.Consent.accept }).click();
    await expect(banner(page)).toHaveCount(0);

    // An event whose $current_url (and initial URL props) carry the token.
    await page
      .getByRole("navigation", { name: en.Language.label })
      .getByRole("link", { name: "Italiano" })
      .click();
    await expect(page).toHaveURL(/\/it\/waitlist\/confirm\?token=/);
    await expect
      .poll(() => ph.bodies.some((b) => b.includes("locale_switched")), {
        timeout: 15_000,
      })
      .toBe(true);

    expect(ph.urls.length).toBeGreaterThan(0);
    for (const url of ph.urls) expect(url).not.toContain(token);
    for (const body of ph.bodies) expect(body).not.toContain(token);
  });

  test("at 360 px the banner does not cover the h1", async ({
    page,
    context,
  }) => {
    await interceptPostHog(context);
    await page.setViewportSize({ width: 360, height: 740 });
    for (const path of ["/en", "/it"]) {
      await page.goto(path);
      await waitForHydration(page);
      const region = await banner(page).boundingBox();
      const h1 = await page.locator("h1").boundingBox();
      expect(region, path).not.toBeNull();
      expect(h1, path).not.toBeNull();
      expect(h1!.y + h1!.height, path).toBeLessThanOrEqual(region!.y);
    }
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("no banner and the content is fully visible", async ({ page }) => {
    await page.goto("/en");
    await expect(page.locator("[data-consent-banner]")).toHaveCount(0);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator("#waitlist form")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    // Opening the settings needs scripts: no dead button without them.
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("button", { name: en.Footer.cookieSettings }),
    ).toBeHidden();
  });
});

// Task 22: the product events follow the same consent. An invited stub user runs a
// Check (scripted AI, as in check.spec.ts) after choosing in the banner.
test.describe("product events in the app", () => {
  test.describe.configure({ timeout: 90_000 });

  async function checkAfterChoice(
    page: Page,
    context: BrowserContext,
    baseURL: string,
    choice: string,
  ) {
    const octet = () => Math.floor(Math.random() * 254) + 1;
    await page.setExtraHTTPHeaders({
      "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
    });
    await context.addCookies([
      {
        name: "ts_test_user",
        value: `e2e_events_${process.pid}_${Date.now()}_${octet()}`,
        url: baseURL,
      },
    ]);
    const created = await page.request.post("/api/test/invites");
    const { code } = (await created.json()) as { code: string };
    await page.goto(`/en/invite/${code}`);
    await expect(page).toHaveURL(/\/en\/app$/);
    await page.route("**/api/check", (route) =>
      route.continue({
        headers: {
          ...route.request().headers(),
          "x-test-ai-script": "menu_ok",
        },
      }),
    );
    await page.goto("/en/app/check");
    await waitForHydration(page);
    await banner(page).getByRole("button", { name: choice }).click();
    await expect(banner(page)).toHaveCount(0);
    await page
      .getByLabel("Take or choose a photo")
      .setInputFiles("tests/fixtures/menu.jpg");
    const city = page.getByLabel("City", { exact: true });
    if ((await city.inputValue()) === "") await city.selectOption("rome");
    await page.getByRole("button", { name: "Check this photo" }).click();
    await expect(
      page.getByRole("heading", { level: 2, name: /Red/ }),
    ).toBeVisible();
  }

  test("after Accept, a Check sends check_requested then check_verdict_shown", async ({
    page,
    context,
    baseURL,
  }) => {
    const ph = await interceptPostHog(context);
    await checkAfterChoice(page, context, baseURL!, en.Consent.accept);
    const all = () => ph.bodies.join("\n");
    await expect
      .poll(() => all().includes("check_verdict_shown"), { timeout: 15_000 })
      .toBe(true);
    const text = all();
    expect(text.indexOf("check_requested")).toBeGreaterThan(-1);
    expect(text.indexOf("check_requested")).toBeLessThan(
      text.indexOf("check_verdict_shown"),
    );
    expect(text).toMatch(/"colour":\s*"red"/);
    // Never the photo context, the place or the user's identifier.
    expect(text).not.toContain("e2e_events_");
  });

  test("a signed-in user withdraws analytics consent from the account page", async ({
    page,
    context,
    baseURL,
  }) => {
    await interceptPostHog(context);
    await page.setExtraHTTPHeaders({ "x-forwarded-for": "10.77.1.9" });
    await context.addCookies([
      {
        name: "ts_test_user",
        value: `e2e_withdraw_${process.pid}_${Date.now()}`,
        url: baseURL!,
      },
    ]);
    const created = await page.request.post("/api/test/invites");
    const { code } = (await created.json()) as { code: string };
    await page.goto(`/en/invite/${code}`);
    await expect(page).toHaveURL(/\/en\/app$/);
    await page.goto("/en/app/account");
    await waitForHydration(page);
    await banner(page).getByRole("button", { name: en.Consent.accept }).click();
    await expect(banner(page)).toHaveCount(0);

    // Next to the other account settings, not only in the site footer.
    const opener = page
      .getByRole("main")
      .getByRole("button", { name: en.Footer.cookieSettings });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await opener.click();
    const dialog = page.getByRole("dialog", { name: en.Consent.settingsTitle });
    const analytics = dialog.getByRole("switch", {
      name: en.Consent.analyticsTitle,
    });
    await expect(analytics).toBeChecked();
    await analytics.uncheck();
    await dialog.getByRole("button", { name: en.Consent.save }).click();
    await expect(dialog).toBeHidden();
    const cookie = (await context.cookies()).find(
      (c) => c.name === "ts_consent",
    );
    await expect(opener).toBeFocused();
    expect(decodeURIComponent(cookie!.value)).toContain('"analytics":false');
  });

  test("after Reject, the same Check sends nothing to PostHog", async ({
    page,
    context,
    baseURL,
  }) => {
    const ph = await interceptPostHog(context);
    await checkAfterChoice(page, context, baseURL!, en.Consent.reject);
    await page.waitForTimeout(1_000);
    expect(ph.count).toBe(0);
  });
});
