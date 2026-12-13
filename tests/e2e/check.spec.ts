import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// The e2e server runs with BETA_APP_ENABLED=true, the auth stub and no AI key. The
// model is replaced by a scripted fake chosen with the x-test-ai-script header, which
// the server honours only in stub mode (src/server/check/ai-scripts.ts). Each test is
// its own signed-in, invited stub user with the 3 free Check credits; the invite comes
// from the stub-only /api/test/invites endpoint, opened from the test's own client IP
// (like invite.spec.ts) so the per-IP invite limit never interferes.

const MENU = "tests/fixtures/menu.jpg";
const UNSUPPORTED = "tests/fixtures/unsupported.jpg";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const COPY = {
  it: {
    verdict: /Rosso/,
    estimate: "È una stima basata sui dati disponibili, non una certezza.",
    saved: /potenzialmente risparmiati/,
    unsupported: /non posso valutare questa foto/i,
    again: "Controlla un'altra foto",
    submit: "Controlla questa foto",
    photo: "Scatta o scegli una foto",
    noCharge: /nessun addebito reale/,
    notHelpful: "Non utile",
    thanks: /Grazie/,
    useLocation: "Usa la mia posizione",
    notNow: "Non ora",
    allow: "Usa la posizione",
    city: "Città",
  },
  en: {
    verdict: /Red/,
    estimate: "This is an estimate based on available data, not a certainty.",
    saved: /potentially saved/,
    unsupported: /can't judge this photo/i,
    again: "Check another photo",
    submit: "Check this photo",
    photo: "Take or choose a photo",
    noCharge: /no real charge/,
    notHelpful: "Not helpful",
    thanks: /Thanks/,
    useLocation: "Use my location",
    notNow: "Not now",
    allow: "Use location",
    city: "City",
  },
} as const;

let users = 0;

async function signInInvited(page: Page, baseURL: string) {
  users += 1;
  const octet = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
  });
  await page.context().addCookies([
    {
      name: "ts_test_user",
      value: `e2e_check_${process.pid}_${Date.now()}_${users}`,
      url: baseURL,
    },
  ]);
  const created = await page.request.post("/api/test/invites");
  const { code } = (await created.json()) as { code: string };
  // A signed-in user opening the link goes to the app, whose layout redeems the code.
  await page.goto(`/en/invite/${code}`);
  await expect(page).toHaveURL(/\/en\/app$/);
}

/** Every /api/check call carries the script the test currently wants. */
async function scriptAi(page: Page) {
  const state = { script: "menu_ok" };
  await page.route("**/api/check", (route) =>
    route.continue({
      headers: {
        ...route.request().headers(),
        "x-test-ai-script": state.script,
      },
    }),
  );
  return state;
}

async function openCheck(page: Page, locale: "en" | "it") {
  await page.goto(`/${locale}/app/check`);
  await expect(page.locator("a[data-ready]").first()).toBeAttached();
}

async function submitPhoto(page: Page, locale: "en" | "it", file = MENU) {
  await page.getByLabel(COPY[locale].photo).setInputFiles(file);
  // A new user has no trip yet, so the city list starts empty and must be chosen.
  const city = page.getByLabel(COPY[locale].city, { exact: true });
  if ((await city.inputValue()) === "") await city.selectOption("rome");
  await page.getByRole("button", { name: COPY[locale].submit }).click();
}

/** An anonymous visitor on an invite's first use (no account). */
async function startAnonymous(page: Page) {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
  });
  const created = await page.request.post("/api/test/invites");
  const { code } = (await created.json()) as { code: string };
  await page.goto(`/en/invite/${code}`);
  await expect(page).toHaveURL(/\/en\/invite\/start$/);
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page).toHaveURL(/\/en\/app$/);
}

test.describe("Check (stub, scripted AI)", () => {
  // Each test signs up, resizes a photo in the browser and calls the app a few times.
  test.describe.configure({ timeout: 90_000 });

  test("a menu photo gives the verdict card with the estimate line and the thumbs save feedback (it)", async ({
    page,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await scriptAi(page);
    await openCheck(page, "it");
    await submitPhoto(page, "it");

    const verdict = page.getByRole("heading", {
      level: 2,
      name: COPY.it.verdict,
    });
    await expect(verdict).toBeVisible();
    // Focus moves to the verdict so a keyboard or screen-reader user lands on it.
    await expect(verdict).toBeFocused();
    await expect(page.getByText(COPY.it.estimate)).toBeVisible();
    await expect(page.getByText(COPY.it.saved)).toBeVisible();
    await expect(page.getByText("Espresso")).toBeVisible();

    const feedback = page.waitForResponse(
      (response) =>
        /\/api\/requests\/[0-9a-f-]+\/feedback$/.test(response.url()) &&
        response.request().method() === "POST",
    );
    const down = page.getByRole("button", { name: COPY.it.notHelpful });
    await down.click();
    const response = await feedback;
    expect(response.status()).toBe(200);
    expect(response.request().postDataJSON()).toEqual({ feedback: "down" });
    await expect(down).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(COPY.it.thanks)).toBeVisible();
  });

  test("the verdict card reads in English too", async ({ page, baseURL }) => {
    await signInInvited(page, baseURL!);
    await scriptAi(page);
    await openCheck(page, "en");
    await submitPhoto(page, "en");
    await expect(
      page.getByRole("heading", { level: 2, name: COPY.en.verdict }),
    ).toBeVisible();
    await expect(page.getByText(COPY.en.estimate)).toBeVisible();
    await expect(page.getByText(COPY.en.saved)).toBeVisible();
  });

  test("an unsupported photo is explained and costs no credit; the 4th real Check meets the paywall", async ({
    page,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    const ai = await scriptAi(page);
    await openCheck(page, "it");

    ai.script = "unsupported";
    await submitPhoto(page, "it", UNSUPPORTED);
    await expect(
      page.getByRole("alert").filter({ hasText: COPY.it.unsupported }),
    ).toBeVisible();

    // The refused photo was refunded: all 3 free credits are still there.
    ai.script = "menu_ok";
    for (let i = 0; i < 3; i += 1) {
      await submitPhoto(page, "it");
      await expect(
        page.getByRole("heading", { level: 2, name: COPY.it.verdict }),
      ).toBeVisible();
      await page.getByRole("button", { name: COPY.it.again }).click();
    }

    await submitPhoto(page, "it");
    await expect(
      page.getByRole("heading", { level: 2, name: /Check gratuiti/ }),
    ).toBeVisible();
    await expect(page.getByText(COPY.it.noCharge).first()).toBeVisible();
    await expect(page.getByText(/4,99.€/)).toBeVisible();
    await expect(page.getByText(/2,99.€/)).toBeVisible();
    await expect(page.getByText(/39.€ all'anno/)).toBeVisible();
    // Each product has its own enabled buy button (Stripe Checkout, test mode).
    const buy = page.getByRole("button", { name: /^Acquista / });
    await expect(buy).toHaveCount(3);
    for (const button of await buy.all()) await expect(button).toBeEnabled();
  });

  test("keyboard only: picker, city, note and submit are reachable in order and the result takes focus", async ({
    page,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await scriptAi(page);
    await openCheck(page, "en");

    // A new user has no trip: the city is chosen first (the empty list is covered by
    // its own test), then the walk starts from the photo picker.
    await page.getByLabel(COPY.en.city, { exact: true }).selectOption("rome");
    const photo = page.getByLabel(COPY.en.photo);
    await photo.focus();
    await photo.setInputFiles(MENU);
    const submit = page.getByRole("button", { name: COPY.en.submit });
    const visited: string[] = [];
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press("Tab");
      visited.push(
        await page.evaluate(
          () =>
            document.activeElement?.getAttribute("name") ??
            document.activeElement?.tagName ??
            "",
        ),
      );
      if (await submit.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(submit).toBeFocused();
    expect(visited).toContain("city");
    expect(visited).toContain("context");

    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { level: 2, name: COPY.en.verdict }),
    ).toBeFocused();

    // Tab reaches the thumbs; Space presses one.
    const up = page.getByRole("button", { name: "Helpful", exact: true });
    for (let i = 0; i < 12; i += 1) {
      if (await up.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await expect(up).toBeFocused();
    await page.keyboard.press("Space");
    await expect(up).toHaveAttribute("aria-pressed", "true");
  });

  test("location fills the city only after the explainer and consent", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 48.8566, longitude: 2.3522 });
    await scriptAi(page);
    await openCheck(page, "it");

    const city = page.getByLabel(COPY.it.city, { exact: true });
    // No trip yet: no city is assumed.
    await expect(city).toHaveValue("");

    // Declining keeps the picker as it was and never asks the browser.
    await page.getByRole("button", { name: COPY.it.useLocation }).click();
    await expect(
      page.getByRole("heading", { name: /posizione/i }),
    ).toBeVisible();
    await expect(page.getByText(/non la salviamo/i)).toBeVisible();
    await page.getByRole("button", { name: COPY.it.notNow }).click();
    await expect(city).toHaveValue("");

    await page.getByRole("button", { name: COPY.it.useLocation }).click();
    await page.getByRole("button", { name: COPY.it.allow }).click();
    await expect(city).toHaveValue("paris");
    // The explainer that held the focus is gone: the focus lands on the city list.
    await expect(city).toBeFocused();
  });

  test("without a trip the city must be chosen before sending", async ({
    page,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await scriptAi(page);
    await openCheck(page, "en");

    const city = page.getByLabel(COPY.en.city, { exact: true });
    await expect(city).toHaveValue("");
    await page.getByLabel(COPY.en.photo).setInputFiles(MENU);
    await page.getByRole("button", { name: COPY.en.submit }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Choose the city first." }),
    ).toBeVisible();
    await expect(city).toBeFocused();
    await expect(city).toHaveAttribute("aria-invalid", "true");

    await city.selectOption("paris");
    await page.getByRole("button", { name: COPY.en.submit }).click();
    await expect(
      page.getByRole("heading", { level: 2, name: COPY.en.verdict }),
    ).toBeVisible();
  });

  test("an anonymous visitor out of credit is asked to sign up, not shown the products", async ({
    page,
  }) => {
    await startAnonymous(page);
    await scriptAi(page);
    await openCheck(page, "en");

    // The invite's first use.
    await submitPhoto(page, "en");
    await expect(
      page.getByRole("heading", { level: 2, name: COPY.en.verdict }),
    ).toBeVisible();

    await page.getByRole("button", { name: COPY.en.again }).click();
    await submitPhoto(page, "en");
    const heading = page.getByRole("heading", {
      level: 2,
      name: "Create an account to keep going",
    });
    await expect(heading).toBeFocused();
    await expect(page.getByText(/You still have 5 free uses/)).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Create an account to keep going" })
        .getByRole("link", { name: "Create an account" }),
    ).toHaveAttribute("href", "/en/sign-up");
    await expect(page.getByRole("button", { name: "Buy" })).toHaveCount(0);
  });

  test("a signed-in user without an invite cannot call the Check API", async ({
    page,
    baseURL,
  }) => {
    await page.context().addCookies([
      {
        name: "ts_test_user",
        value: `e2e_check_closed_${process.pid}_${Date.now()}`,
        url: baseURL!,
      },
    ]);
    const response = await page.request.post("/api/check", {
      multipart: {
        image: {
          name: "photo.jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.from([0xff, 0xd8, 0xff]),
        },
        city: "rome",
      },
    });
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual({ error: "closed" });
  });

  test("axe passes on the form, the verdict and the paywall; no horizontal scroll at 360 px", async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await signInInvited(page, baseURL!);
    const ai = await scriptAi(page);
    await openCheck(page, "it");

    const audit = async () => {
      expect(
        (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations,
      ).toEqual([]);
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    };

    await audit();
    await submitPhoto(page, "it");
    await expect(
      page.getByRole("heading", { level: 2, name: COPY.it.verdict }),
    ).toBeVisible();
    await audit();

    // Spend the other 2 credits, then the paywall.
    for (let i = 0; i < 2; i += 1) {
      await page.getByRole("button", { name: COPY.it.again }).click();
      await submitPhoto(page, "it");
      await expect(
        page.getByRole("heading", { level: 2, name: COPY.it.verdict }),
      ).toBeVisible();
    }
    await page.getByRole("button", { name: COPY.it.again }).click();
    ai.script = "menu_ok";
    await submitPhoto(page, "it");
    await expect(page.getByText(COPY.it.noCharge).first()).toBeVisible();
    await audit();
  });

  test("the photo opt-in is per photo: unticked after a new choice and after a new Check", async ({
    page,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    // Answer the request here (no AI, no upload) and record what was sent.
    const sent: boolean[] = [];
    await page.route("**/api/check", async (route) => {
      sent.push(/name="savePhoto"/.test(route.request().postData() ?? ""));
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          result: {
            requestId: "00000000-0000-4000-8000-000000000001",
            verdict: "green",
            confidence: "high",
            beta: false,
            items: [],
            hiddenCosts: [],
            instead: "",
            scams: [],
            savedEur: 0,
            city: "rome",
          },
        }),
      });
    });
    await openCheck(page, "en");

    const photo = page.getByLabel(COPY.en.photo);
    const optIn = page.getByRole("checkbox", { name: /keep this photo/i });
    await expect(optIn).not.toBeChecked();

    // Choosing another photo clears the tick.
    await photo.setInputFiles(MENU);
    await optIn.check();
    await photo.setInputFiles(UNSUPPORTED);
    await expect(optIn).not.toBeChecked();

    // Ticked for this photo: it is sent with the opt-in.
    await optIn.check();
    await page.getByLabel(COPY.en.city, { exact: true }).selectOption("rome");
    await page.getByRole("button", { name: COPY.en.submit }).click();
    await expect(
      page.getByRole("heading", { level: 2, name: /Green/ }),
    ).toBeVisible();
    expect(sent).toEqual([true]);

    // A new Check starts unticked and is sent without it.
    await page.getByRole("button", { name: COPY.en.again }).click();
    await expect(optIn).not.toBeChecked();
    await submitPhoto(page, "en");
    await expect(
      page.getByRole("heading", { level: 2, name: /Green/ }),
    ).toBeVisible();
    expect(sent).toEqual([true, false]);
  });
});
