import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

// Same setup as check.spec.ts: BETA_APP_ENABLED=true, the auth stub, no AI key. The
// places and the weather are the offline fakes (no PLACES_PROVIDER / WEATHER_PROVIDER
// in the e2e env), placed around whatever point is searched, and the model is a
// scripted fake chosen with the x-test-ai-script header, honoured only in stub mode
// (src/server/now/ai-scripts.ts). "Go" links point at Google Maps: every request to
// google.com is answered here, so nothing leaves the machine.

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const LISBON = { latitude: 38.7223, longitude: -9.1393 };
// Milan: more than 50 km from every launch city, so the city is "other".
const MILAN = { latitude: 45.4642, longitude: 9.19 };

const COPY = {
  it: {
    submit: "Dimmi dove andare",
    explainer: "Usiamo la tua posizione?",
    allow: "Usa la posizione",
    notNow: "Non ora",
    area: "Sono vicino a…",
    spin: "Gira la carta",
    back: "Carta precedente",
    go: /^Vai/,
    walk: /min a piedi/,
    openUntil: /aperto fino alle/i,
    planB: /Piano B/,
    tooFew: /c'è poco di aperto/,
    noCredit: /Nessun credito usato/,
    again: "Nuova ricerca",
    energyLow: "Poca",
    energyHigh: "Tanta",
    see: "Vedere qualcosa",
    eat: "Mangiare",
    locationFailed: /Non riusciamo a trovare la tua posizione/,
    betaOther: "Beta fuori dalle città di lancio",
    hoursNote: "Orari da OpenStreetMap: verifica sul posto.",
  },
  en: {
    submit: "Tell me where to go",
    explainer: "Use your location?",
    allow: "Use location",
    spin: "Spin the card",
    back: "Previous card",
    again: "New search",
    energyHigh: "Lots",
    eat: "Eat",
  },
} as const;

let users = 0;

const octet = () => Math.floor(Math.random() * 254) + 1;

async function signInInvited(page: Page, baseURL: string) {
  users += 1;
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
  });
  await page.context().addCookies([
    {
      name: "ts_test_user",
      value: `e2e_now_${process.pid}_${Date.now()}_${users}`,
      url: baseURL,
    },
  ]);
  const created = await page.request.post("/api/test/invites");
  const { code } = (await created.json()) as { code: string };
  await page.goto(`/en/invite/${code}`);
  await expect(page).toHaveURL(/\/en\/app$/);
}

/** An anonymous visitor on an invite's first use (no account). */
async function startAnonymous(page: Page) {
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

/** Every /api/now call carries the script the test currently wants. */
async function scriptAi(page: Page, script = "now_spins") {
  const state = { script };
  await page.route("**/api/now", (route) =>
    route.continue({
      headers: {
        ...route.request().headers(),
        "x-test-ai-script": state.script,
      },
    }),
  );
  return state;
}

/** Answers the maps links here; counts the Go calls. */
async function watchGo(context: BrowserContext, page: Page) {
  await context.route("https://www.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>maps</title>" }),
  );
  const calls: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/now\/[0-9a-f-]+\/go$/.test(request.url())) {
      calls.push(request.postData() ?? "");
    }
  });
  return calls;
}

async function grantLocation(
  context: BrowserContext,
  where: { latitude: number; longitude: number } = LISBON,
) {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(where);
}

async function openNow(page: Page, locale: "en" | "it") {
  await page.goto(`/${locale}/app/now`);
  await expect(page.locator("a[data-ready]").first()).toBeAttached();
  await expect(page.locator("form[data-hydrated]")).toBeAttached();
}

/** Submit, agree in the explainer, wait for the card. */
async function searchWithLocation(page: Page, locale: "en" | "it" = "it") {
  await page.getByRole("button", { name: COPY[locale].submit }).click();
  await expect(
    page.getByRole("heading", { name: COPY[locale].explainer }),
  ).toBeVisible();
  await page.getByRole("button", { name: COPY[locale].allow }).click();
}

const card = (page: Page) => page.locator("[data-now-live]");
const placeName = (page: Page) => card(page).getByRole("heading", { level: 2 });

test.describe("Now (stub, fake places, scripted AI)", () => {
  test.describe.configure({ timeout: 90_000 });

  test("the explainer comes first, then the Italian card; Spin three times, then disabled; Go fires once", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await grantLocation(context);
    await scriptAi(page, "now_spins");
    const goCalls = await watchGo(context, page);
    await openNow(page, "it");

    // Nothing is asked before the explainer.
    await page.getByRole("button", { name: COPY.it.submit }).click();
    const explainer = page.getByRole("heading", { name: COPY.it.explainer });
    await expect(explainer).toBeVisible();
    await expect(explainer).toBeFocused();
    await page.getByRole("button", { name: COPY.it.allow }).click();

    await expect(placeName(page)).toHaveText("Trattoria Esempio");
    await expect(placeName(page)).toBeFocused();
    await expect(card(page).getByText(COPY.it.walk)).toBeVisible();
    await expect(card(page).getByText(COPY.it.openUntil)).toBeVisible();
    await expect(page.getByText(COPY.it.planB)).toBeVisible();
    await expect(page.getByText("Bar Ensaio")).toBeVisible();
    // A live card carries no "Example" tag.
    await expect(page.locator("[data-example-tag]")).toHaveCount(0);

    // Attribution and the opening-hours note.
    await expect(
      page.getByRole("link", { name: "© OpenStreetMap contributors" }),
    ).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
    await expect(
      page.getByRole("link", { name: /MET Norway/ }),
    ).toHaveAttribute("href", "https://www.met.no/en");
    await expect(page.getByText(COPY.it.hoursNote)).toBeVisible();
    // A launch city: no "beta outside launch cities" label.
    await expect(page.getByText(COPY.it.betaOther)).toHaveCount(0);

    const spin = page.getByRole("button", { name: COPY.it.spin });
    for (const next of [
      "Miradouro Fictício",
      "Burger Fictício 24h",
      "The Fixture Pub",
    ]) {
      await expect(spin).toBeEnabled();
      await spin.click();
      await expect(placeName(page)).toHaveText(next);
    }
    await expect(spin).toBeDisabled();
    await spin.click({ force: true });
    await expect(placeName(page)).toHaveText("The Fixture Pub");

    // Previous card goes back one option at a time; there is none on the first card.
    const back = page.getByRole("button", { name: COPY.it.back });
    await back.click();
    await expect(placeName(page)).toHaveText("Burger Fictício 24h");
    await expect(spin).toBeEnabled();
    await back.click();
    await back.click();
    await expect(back).toHaveCount(0);
    await spin.click();
    await spin.click();
    await spin.click();
    await expect(placeName(page)).toHaveText("The Fixture Pub");

    // Go opens the maps link and records the choice, once per request.
    const go = card(page).getByRole("link", { name: COPY.it.go });
    await expect(go).toHaveAttribute(
      "href",
      /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/,
    );
    const firstGo = page.waitForResponse(/\/api\/now\/[0-9a-f-]+\/go$/);
    const popup = page.waitForEvent("popup");
    await go.click();
    await (await popup).close();
    expect((await firstGo).status()).toBe(200);
    const again = page.waitForEvent("popup");
    await go.click();
    await (await again).close();
    await page.waitForTimeout(500);
    expect(goCalls).toHaveLength(1);
    expect(JSON.parse(goCalls[0]!)).toEqual({ placeId: "osm:node:9100006" });
  });

  test("Go opened with the middle button (new tab) is recorded too", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await grantLocation(context);
    await scriptAi(page, "now_spins");
    const goCalls = await watchGo(context, page);
    await openNow(page, "it");
    await searchWithLocation(page);
    await expect(placeName(page)).toHaveText("Trattoria Esempio");

    const go = card(page).getByRole("link", { name: COPY.it.go });
    const recorded = page.waitForResponse(/\/api\/now\/[0-9a-f-]+\/go$/);
    const tab = context.waitForEvent("page");
    await go.click({ button: "middle" });
    await (await tab).close();
    expect((await recorded).status()).toBe(200);
    expect(goCalls).toHaveLength(1);
    expect(JSON.parse(goCalls[0]!)).toEqual({ placeId: "osm:node:9100001" });
  });

  test("geolocation denied: the area fallback works", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await context.clearPermissions();
    await scriptAi(page, "now_spins");
    await openNow(page, "it");

    // Agreeing in the explainer while the browser refuses: the area list takes over.
    await searchWithLocation(page);
    await expect(page.getByText(COPY.it.locationFailed)).toBeVisible();
    const area = page.getByLabel(COPY.it.area);
    await expect(area).toBeFocused();
    await area.selectOption("lisbon");
    await page.getByRole("button", { name: COPY.it.submit }).click();
    await expect(placeName(page)).toHaveText("Trattoria Esempio");

    // Declining the explainer goes straight to the area list too.
    await page.getByRole("button", { name: COPY.it.again }).click();
    await page.getByRole("button", { name: "Usa la mia posizione" }).click();
    await page.getByRole("button", { name: COPY.it.notNow }).click();
    await expect(page.getByLabel(COPY.it.area)).toBeFocused();
  });

  test("too few places open: the honest answer, no credit used", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await grantLocation(context);
    await scriptAi(page, "now_spins");
    await openNow(page, "it");

    // Low energy keeps the walk short: only one place to see is in reach.
    await page.getByRole("radio", { name: COPY.it.see }).check();
    await page.getByRole("radio", { name: COPY.it.energyLow }).check();
    await searchWithLocation(page);
    const heading = page.getByRole("heading", {
      level: 2,
      name: COPY.it.tooFew,
    });
    await expect(heading).toBeVisible();
    await expect(heading).toBeFocused();
    await expect(page.getByText(COPY.it.noCredit)).toBeVisible();
    await expect(page.getByText(/più energia/)).toBeVisible();
  });

  test("the second request in the trip is one tap, and the choices survive a reload", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await grantLocation(context);
    await scriptAi(page, "now_ok");
    await openNow(page, "en");

    await page.getByRole("radio", { name: COPY.en.eat, exact: true }).check();
    await page.getByRole("radio", { name: COPY.en.energyHigh }).check();
    await searchWithLocation(page, "en");
    await expect(placeName(page)).toHaveText("Trattoria Esempio");

    // One tap: same choices, location already agreed, no explainer.
    await page.getByRole("button", { name: COPY.en.again }).click();
    await page.getByRole("button", { name: COPY.en.submit }).click();
    await expect(placeName(page)).toHaveText("Trattoria Esempio");
    await expect(
      page.getByRole("heading", { name: COPY.en.explainer }),
    ).toHaveCount(0);

    // The trip remembers them (trips.now_defaults).
    await openNow(page, "en");
    await expect(
      page.getByRole("radio", { name: COPY.en.eat, exact: true }),
    ).toBeChecked();
    await expect(
      page.getByRole("radio", { name: COPY.en.energyHigh }),
    ).toBeChecked();
    await page.getByRole("button", { name: COPY.en.submit }).click();
    await expect(placeName(page)).toHaveText("Trattoria Esempio");
  });

  test("an anonymous visitor: choices kept in this browser; out of credit, asked to sign up", async ({
    page,
    context,
  }) => {
    await startAnonymous(page);
    await grantLocation(context);
    await scriptAi(page, "now_ok");
    await openNow(page, "en");

    await page.getByRole("radio", { name: COPY.en.eat, exact: true }).check();
    await searchWithLocation(page, "en");
    await expect(placeName(page)).toHaveText("Trattoria Esempio");
    const stored = await page.evaluate(() =>
      localStorage.getItem("ts_now_defaults"),
    );
    expect(JSON.parse(stored!)).toMatchObject({
      defaults: { intent: "eat", place: "gps" },
    });

    await openNow(page, "en");
    await expect(
      page.getByRole("radio", { name: COPY.en.eat, exact: true }),
    ).toBeChecked();
    await page.getByRole("button", { name: COPY.en.submit }).click();
    const heading = page.getByRole("heading", {
      level: 2,
      name: "Create an account to keep going",
    });
    await expect(heading).toBeFocused();
    await expect(page.getByText(/You still have 5 free uses/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Buy" })).toHaveCount(0);
  });

  test("outside the launch cities the card says beta", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await grantLocation(context, MILAN);
    await scriptAi(page, "now_ok");
    await openNow(page, "it");
    await page.getByRole("radio", { name: COPY.it.eat, exact: true }).check();
    await searchWithLocation(page);
    await expect(placeName(page)).toHaveText("Trattoria Esempio");
    await expect(page.getByText(COPY.it.betaOther)).toBeVisible();
  });

  test("keyboard only: form, explainer, card and Spin", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await grantLocation(context);
    await scriptAi(page, "now_spins");
    await openNow(page, "en");

    const submit = page.getByRole("button", { name: COPY.en.submit });
    await page.getByRole("radio", { name: "Surprise me" }).focus();
    const visited: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      await page.keyboard.press("Tab");
      visited.push(
        await page.evaluate(
          () => document.activeElement?.getAttribute("name") ?? "",
        ),
      );
      if (await submit.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(submit).toBeFocused();
    for (const name of ["budget", "energy", "group", "stroller"]) {
      expect(visited).toContain(name);
    }
    // Arrow keys move within a radio group.
    await page.getByRole("radio", { name: "Surprise me" }).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(
      page.getByRole("radio", { name: "Something to see" }),
    ).toBeChecked();
    await page.keyboard.press("ArrowRight");
    await expect(
      page.getByRole("radio", { name: "Surprise me" }),
    ).toBeChecked();

    await submit.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { name: COPY.en.explainer }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: COPY.en.allow }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(placeName(page)).toBeFocused();

    const spin = page.getByRole("button", { name: COPY.en.spin });
    for (let i = 0; i < 6; i += 1) {
      if (await spin.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await expect(spin).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(placeName(page)).toHaveText("Miradouro Fictício");
    // The focus stays on Spin, and the new option is announced.
    await expect(spin).toBeFocused();
    await expect(page.locator("[data-now-announce]")).toContainText(
      "Miradouro Fictício",
    );
  });

  test("the card animates a spin, and not under reduced motion", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await grantLocation(context);
    await scriptAi(page, "now_spins");
    await openNow(page, "en");
    await searchWithLocation(page, "en");
    await expect(placeName(page)).toHaveText("Trattoria Esempio");
    const spin = page.getByRole("button", { name: COPY.en.spin });
    const animation = () =>
      card(page).evaluate((el) => getComputedStyle(el).animationName);

    await spin.click();
    await expect(placeName(page)).toHaveText("Miradouro Fictício");
    expect(await animation()).toBe("now-spin-in");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await spin.click();
    await expect(placeName(page)).toHaveText("Burger Fictício 24h");
    expect(await animation()).toBe("none");
    // A swipe still spins, without moving the card.
    const box = (await card(page).boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width - 20, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, y, { steps: 4 });
    expect(
      await card(page).evaluate((el) => getComputedStyle(el).translate),
    ).toBe("none");
    await page.mouse.move(box.x + 20, y, { steps: 4 });
    await page.mouse.up();
    await expect(placeName(page)).toHaveText("The Fixture Pub");
  });

  test("axe passes on the form, the explainer, the card and the too-few answer; no horizontal scroll at 360 px", async ({
    page,
    context,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await signInInvited(page, baseURL!);
    await grantLocation(context);
    await scriptAi(page, "now_spins");
    await openNow(page, "it");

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
    await page.getByRole("button", { name: COPY.it.submit }).click();
    await expect(
      page.getByRole("heading", { name: COPY.it.explainer }),
    ).toBeVisible();
    await audit();
    await page.getByRole("button", { name: COPY.it.allow }).click();
    await expect(placeName(page)).toHaveText("Trattoria Esempio");
    await audit();

    await page.getByRole("button", { name: COPY.it.again }).click();
    await page.getByRole("radio", { name: COPY.it.see }).check();
    await page.getByRole("radio", { name: COPY.it.energyLow }).check();
    await page.getByRole("button", { name: COPY.it.submit }).click();
    await expect(
      page.getByRole("heading", { level: 2, name: COPY.it.tooFew }),
    ).toBeVisible();
    await audit();
  });
});
