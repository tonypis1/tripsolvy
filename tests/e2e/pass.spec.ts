import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import Stripe from "stripe";

// Buying a Trip Pass end to end, without Stripe: the e2e env runs the fake Stripe
// gateway (STRIPE_PROVIDER defaults to fake off Vercel), whose "Checkout" URL is the
// success URL itself. The test then posts the checkout.session.completed event Stripe
// would send, signed with the e2e webhook secret (playwright.config.ts), as the
// webhook route requires. Now uses the offline fakes and a scripted AI (now.spec.ts).

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const WEBHOOK_SECRET = "whsec_e2e";
const LISBON = { latitude: 38.7223, longitude: -9.1393 };
const PARIS = { latitude: 48.8566, longitude: 2.3522 };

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
      value: `e2e_pass_${process.pid}_${Date.now()}_${users}`,
      url: baseURL,
    },
  ]);
  const created = await page.request.post("/api/test/invites");
  const { code } = (await created.json()) as { code: string };
  await page.goto(`/it/invite/${code}`);
  await expect(page).toHaveURL(/\/it\/app$/);
  // Spend nothing to reach the paywall: take the free credits away.
  const emptied = await page.request.post("/api/test/credits");
  expect(emptied.ok()).toBe(true);
}

async function scriptAi(page: Page) {
  await page.route("**/api/now", (route) =>
    route.continue({
      headers: { ...route.request().headers(), "x-test-ai-script": "now_ok" },
    }),
  );
}

async function at(
  context: BrowserContext,
  where: { latitude: number; longitude: number },
) {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(where);
}

async function askNow(page: Page) {
  await page.goto("/it/app/now");
  await expect(page.locator("form[data-hydrated]")).toBeAttached();
  await page.getByRole("button", { name: "Dimmi dove andare" }).click();
  const allow = page.getByRole("button", { name: "Usa la posizione" });
  // The explainer shows only until the location is agreed once in this trip.
  if (await allow.isVisible({ timeout: 2_000 }).catch(() => false)) {
    await allow.click();
  }
}

/** What Stripe sends when the test Checkout is paid, signed for the webhook route. */
async function payCheckout(page: Page, sessionId: string) {
  const payload = JSON.stringify({
    id: `evt_e2e_${sessionId}`,
    object: "event",
    type: "checkout.session.completed",
    livemode: false,
    created: Math.floor(Date.now() / 1000),
    api_version: "2026-11-18.endive",
    data: {
      object: {
        id: sessionId,
        object: "checkout.session",
        livemode: false,
        payment_status: "paid",
        payment_intent: `pi_${sessionId}`,
        subscription: null,
        customer: null,
        consent: { terms_of_service: "accepted" },
        metadata: {},
      },
    },
  });
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: WEBHOOK_SECRET,
  });
  const response = await page.request.post("/api/stripe/webhook", {
    data: payload,
    headers: {
      "content-type": "application/json",
      "stripe-signature": signature,
    },
  });
  expect(await response.json()).toEqual({ handled: "fulfilled" });
}

test.describe("Trip Pass purchase (stub, fake Stripe)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("paywall → buy a Trip Pass → active from first use; bound to Lisbon, refused in Paris", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await scriptAi(page);
    await at(context, LISBON);

    // Out of free credits: the Now paywall offers the Trip Pass.
    await askNow(page);
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: "Hai finito i Now gratuiti",
      }),
    ).toBeVisible();
    // Testers learn which card to use before the Checkout, never a real one.
    const testCard = page.getByTestId("test-card");
    await expect(testCard).toContainText("4242 4242 4242 4242");
    await expect(testCard).toContainText("mai una carta vera");
    const buy = page.getByRole("button", { name: "Acquista Trip Pass" });
    await expect(buy).toHaveAccessibleDescription(/4242 4242 4242 4242/);
    await page.setViewportSize({ width: 360, height: 740 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await buy.click();

    // The fake Checkout lands on the pass page with the session id, as Stripe does.
    await expect(page).toHaveURL(
      /\/it\/app\/pass\?checkout=success&product=trip_pass&session_id=cs_test_fake_/,
    );
    await expect(
      page.getByText(/^Pagamento di prova completato/),
    ).toBeVisible();
    const sessionId = new URL(page.url()).searchParams.get("session_id")!;
    await payCheckout(page, sessionId);

    await page.goto("/it/app/pass");
    const pass = page.getByTestId("pass-trip");
    await expect(pass).toContainText(/attivo dal primo utilizzo/i);
    // A second pass cannot be bought while this one waits.
    await expect(
      page.getByRole("button", { name: "Acquista Trip Pass" }),
    ).toHaveCount(0);

    // The first request binds the pass to Lisbon.
    await askNow(page);
    await expect(
      page.locator("[data-now-live]").getByRole("heading", { level: 2 }),
    ).toHaveText("Trattoria Esempio");
    await page.goto("/it/app/pass");
    await expect(pass).toContainText("Attivo a Lisbona");
    await expect(pass).toContainText("1 di 40 richieste usate");

    // In Paris the pass does not apply (Review Focus 5).
    await at(context, PARIS);
    await askNow(page);
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: "Il tuo Trip Pass vale per Lisbona",
      }),
    ).toBeVisible();
  });

  test("axe passes on the pass page, before and after a purchase", async ({
    page,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await page.goto("/it/app/pass");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Pass e acquisti",
    );
    let results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations).toEqual([]);

    await page.getByRole("button", { name: "Acquista Check Pack" }).click();
    await expect(page).toHaveURL(/session_id=cs_test_fake_/);
    const sessionId = new URL(page.url()).searchParams.get("session_id")!;
    await payCheckout(page, sessionId);
    await page.goto("/it/app/pass");
    await expect(page.getByTestId("pass-check")).toContainText(
      "5 Check rimasti",
    );
    results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations).toEqual([]);
  });
});
