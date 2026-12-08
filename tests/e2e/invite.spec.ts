import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

// The e2e server runs with BETA_APP_ENABLED=true and the auth stub. Invites come from
// the stub-only /api/test/invites endpoint (the local PGlite database is owned by the
// server process). Each test opens links from its own client IP (x-forwarded-for) so
// the per-IP invite limit never interferes.

function randomIp() {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

async function newCode(request: APIRequestContext): Promise<string> {
  const response = await request.post("/api/test/invites");
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { code: string }).code;
}

async function useOwnIp(page: Page) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
}

const HOME = { en: "What do you need?", it: "Di cosa hai bisogno?" };
const CLOSED = { en: "The beta is closed", it: "La beta è chiusa" };
const START = { en: "Start", it: "Inizia" };

// The link lands on the "Start" page (the GET claims nothing, ruling R16); the
// button's server action claims the code's anonymous session. It is a plain form
// POST, so it works before hydration.
async function pressStart(page: Page, locale: "en" | "it") {
  await expect(page).toHaveURL(new RegExp(`/${locale}/invite/start$`));
  await page.getByRole("button", { name: START[locale] }).click();
}

async function cookieNames(context: {
  cookies(): Promise<{ name: string }[]>;
}) {
  return (await context.cookies()).map((c) => c.name);
}

test.describe("invites (stub)", () => {
  test("an invite link with no account opens the app home in the link's locale", async ({
    page,
    context,
  }) => {
    await useOwnIp(page);
    const code = await newCode(page.request);
    await page.goto(`/it/invite/${code}`);
    expect(await cookieNames(context)).toContain("ts_invite");
    expect(await cookieNames(context)).not.toContain("ts_anon");
    await pressStart(page, "it");
    await expect(page).toHaveURL(/\/it\/app$/);
    await expect(
      page.getByRole("heading", { level: 1, name: HOME.it }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Now/ })).toBeVisible();
    await expect(page.getByText("Presto")).toBeVisible();
    const names = (await context.cookies()).map((c) => c.name);
    expect(names).toContain("ts_anon");
    expect(names).toContain("ts_invite");
    const anon = (await context.cookies()).find((c) => c.name === "ts_anon");
    expect(anon?.httpOnly).toBe(true);

    // The same device opening the link again goes straight back to the app.
    await page.goto(`/it/invite/${code}`);
    await expect(page).toHaveURL(/\/it\/app$/);
  });

  test("a plain GET of the link (a mail scanner) claims nothing: the recipient still gets the first use", async ({
    page,
    browser,
    playwright,
    baseURL,
  }) => {
    const code = await newCode(page.request);
    const scanner = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { "x-forwarded-for": randomIp() },
    });
    try {
      const response = await scanner.get(`/en/invite/${code}`);
      expect(response.status()).toBe(200);
      expect(response.url()).toMatch(/\/en\/invite\/start$/);
      const names = (await scanner.storageState()).cookies.map((c) => c.name);
      expect(names).toContain("ts_invite");
      expect(names).not.toContain("ts_anon");
    } finally {
      await scanner.dispose();
    }

    const recipient = await browser.newContext();
    try {
      const page2 = await recipient.newPage();
      await useOwnIp(page2);
      await page2.goto(`/en/invite/${code}`);
      await pressStart(page2, "en");
      await expect(page2).toHaveURL(/\/en\/app$/);
      expect(await cookieNames(recipient)).toContain("ts_anon");
    } finally {
      await recipient.close();
    }
  });

  test("Start without an invite cookie shows the closed screen", async ({
    page,
    context,
  }) => {
    await page.goto("/en/invite/start");
    await page.getByRole("button", { name: START.en }).click();
    await expect(page).toHaveURL(/\/en\/invite$/);
    await expect(
      page.getByRole("heading", { level: 1, name: CLOSED.en }),
    ).toBeVisible();
    expect(await cookieNames(context)).not.toContain("ts_anon");
  });

  test("stub sign-up redeems the code and the app opens", async ({
    page,
    context,
    baseURL,
  }) => {
    await useOwnIp(page);
    const code = await newCode(page.request);
    await page.goto(`/en/invite/${code}`);
    await pressStart(page, "en");
    await expect(page).toHaveURL(/\/en\/app$/);

    await page.getByRole("link", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/en\/sign-up$/);
    await expect(page.locator("a[data-ready]").first()).toBeAttached();
    await page.getByLabel(/Test identifier/i).fill(`e2e_invitee_${Date.now()}`);
    await page.getByRole("button", { name: /Sign in/i }).click();
    await expect(page).toHaveURL(/\/en\/app$/);
    await expect(
      page.getByRole("heading", { level: 1, name: HOME.en }),
    ).toBeVisible();
    // Signed in: no anonymous prompt any more.
    await expect(
      page.getByRole("link", { name: "Create account" }),
    ).toHaveCount(0);

    // The redemption is stored: without the invite cookies the app still opens.
    await context.clearCookies({ name: "ts_invite" });
    await context.clearCookies({ name: "ts_anon" });
    expect(baseURL).toBeTruthy();
    await page.reload();
    await expect(
      page.getByRole("heading", { level: 1, name: HOME.en }),
    ).toBeVisible();
  });

  test("a second device on an opened code goes to sign-up", async ({
    page,
    browser,
  }) => {
    await useOwnIp(page);
    const code = await newCode(page.request);
    await page.goto(`/en/invite/${code}`);
    await pressStart(page, "en");
    await expect(page).toHaveURL(/\/en\/app$/);

    const other = await browser.newContext();
    try {
      const second = await other.newPage();
      await useOwnIp(second);
      await second.goto(`/en/invite/${code}`);
      await pressStart(second, "en");
      await expect(second).toHaveURL(/\/en\/sign-up$/);
      const names = (await other.cookies()).map((c) => c.name);
      expect(names).toContain("ts_invite");
      expect(names).not.toContain("ts_anon");
    } finally {
      await other.close();
    }
  });

  test("a device with a stale ts_anon cookie on an opened code goes to sign-up", async ({
    page,
    browser,
    baseURL,
  }) => {
    await useOwnIp(page);
    const code = await newCode(page.request);
    await page.goto(`/en/invite/${code}`);
    await pressStart(page, "en");
    await expect(page).toHaveURL(/\/en\/app$/);

    const other = await browser.newContext();
    try {
      await other.addCookies([
        {
          name: "ts_anon",
          value: "00000000-0000-4000-8000-000000000000.forged",
          url: baseURL!,
        },
      ]);
      const second = await other.newPage();
      await useOwnIp(second);
      await second.goto(`/en/invite/${code}`);
      await pressStart(second, "en");
      await expect(second).toHaveURL(/\/en\/sign-up$/);
    } finally {
      await other.close();
    }
  });

  test("a signed-in invited user opening another link leaves its first use to the recipient", async ({
    page,
    context,
    browser,
    baseURL,
  }) => {
    await useOwnIp(page);
    await context.addCookies([
      {
        name: "ts_test_user",
        value: `e2e_holder_${Date.now()}`,
        url: baseURL!,
      },
    ]);
    // The user's own invite: signed in, so the gate redeems it.
    await page.goto(`/en/invite/${await newCode(page.request)}`);
    await expect(page).toHaveURL(/\/en\/app$/);
    await expect(
      page.getByRole("heading", { level: 1, name: HOME.en }),
    ).toBeVisible();

    // Someone else's link: the user stays in their app, no anonymous session.
    const theirs = await newCode(page.request);
    await page.goto(`/en/invite/${theirs}`);
    await expect(page).toHaveURL(/\/en\/app$/);
    await expect(
      page.getByRole("heading", { level: 1, name: HOME.en }),
    ).toBeVisible();
    expect((await context.cookies()).map((c) => c.name)).not.toContain(
      "ts_anon",
    );

    // The real recipient still gets the anonymous first use.
    const recipient = await browser.newContext();
    try {
      const page2 = await recipient.newPage();
      await useOwnIp(page2);
      await page2.goto(`/en/invite/${theirs}`);
      await pressStart(page2, "en");
      await expect(page2).toHaveURL(/\/en\/app$/);
      expect((await recipient.cookies()).map((c) => c.name)).toContain(
        "ts_anon",
      );
    } finally {
      await recipient.close();
    }
  });

  for (const locale of ["en", "it"] as const) {
    test(`a stub user with no invite sees the closed screen (${locale})`, async ({
      context,
      page,
      baseURL,
    }) => {
      await context.addCookies([
        {
          name: "ts_test_user",
          value: `e2e_uninvited_${locale}`,
          url: baseURL!,
        },
      ]);
      const response = await page.goto(`/${locale}/app`);
      expect(response?.status()).toBe(200);
      await expect(
        page.getByRole("heading", { level: 1, name: CLOSED[locale] }),
      ).toBeVisible();
      await expect(page.locator("main").getByRole("link")).toHaveAttribute(
        "href",
        `/${locale}#waitlist`,
      );
    });
  }

  test("an unknown code shows the same friendly closed screen with status 200", async ({
    page,
    context,
  }) => {
    await useOwnIp(page);
    const response = await page.goto("/en/invite/AAAAAAAAAAAAAAAAAAAAAAAAAA");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: CLOSED.en }),
    ).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    const names = (await context.cookies()).map((c) => c.name);
    expect(names).not.toContain("ts_anon");
    expect(names).not.toContain("ts_invite");
  });
});
