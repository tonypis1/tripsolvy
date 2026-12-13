import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Sharing a Check verdict by link (stub auth, scripted AI; see check.spec.ts for the
// setup). The share sheet is replaced by the copy fallback (no navigator.share), so the
// test reads the link from the field the button shows.

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MENU = "tests/fixtures/menu.jpg";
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
      value: `e2e_share_${process.pid}_${Date.now()}_${users}`,
      url: baseURL,
    },
  ]);
  const created = await page.request.post("/api/test/invites");
  const { code } = (await created.json()) as { code: string };
  await page.goto(`/it/invite/${code}`);
  await expect(page).toHaveURL(/\/it\/app$/);
}

async function checkMenu(page: Page) {
  await page.route("**/api/check", (route) =>
    route.continue({
      headers: { ...route.request().headers(), "x-test-ai-script": "menu_ok" },
    }),
  );
  await page.goto("/it/app/check");
  await expect(page.locator("a[data-ready]").first()).toBeAttached();
  await page.getByLabel("Scatta o scegli una foto").setInputFiles(MENU);
  await page.getByLabel("Città", { exact: true }).selectOption("rome");
  await page.getByRole("button", { name: "Controlla questa foto" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: /Rosso/ }),
  ).toBeVisible();
}

test.describe("Share a Check verdict (stub, scripted AI)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("share → public noindex page without photo or prices paid, its PNG preview, then stop → no longer shared", async ({
    page,
    browser,
    baseURL,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
    });
    await signInInvited(page, baseURL!);
    await checkMenu(page);

    await page.getByRole("button", { name: "Condividi il verdetto" }).click();
    const link = page.getByLabel("Link del verdetto");
    await expect(link).toHaveValue(/\/it\/s\/[0-9a-f-]{36}$/);
    const url = await link.inputValue();

    // A visitor with no account and no JavaScript sees the verdict.
    const visitor = await browser.newContext({ javaScriptEnabled: false });
    const shared = await visitor.newPage();
    const response = await shared.goto(url);
    expect(response!.status()).toBe(200);
    await expect(
      shared.getByRole("heading", { level: 1, name: "Un Check di TripSolvy" }),
    ).toBeVisible();
    await expect(
      shared.getByRole("heading", { level: 2, name: /Rosso/ }),
    ).toBeVisible();
    await expect(shared.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    // No price paid and no photo on the public page.
    await expect(shared.getByText(/Richiesto:/)).toHaveCount(0);
    await expect(shared.locator("main img")).toHaveCount(0);

    // The link preview image is a PNG.
    const ogUrl = await shared
      .locator('meta[property="og:image"]')
      .first()
      .getAttribute("content");
    expect(ogUrl).toContain("/s/");
    const og = await visitor.request.get(
      new URL(new URL(ogUrl!).pathname, baseURL).toString(),
    );
    expect(og.status()).toBe(200);
    expect(og.headers()["content-type"]).toContain("image/png");

    // Axe needs scripts: the same page for another visitor, with JavaScript on.
    const reader = await browser.newContext();
    const readerPage = await reader.newPage();
    await readerPage.goto(url);
    const results = await new AxeBuilder({ page: readerPage })
      .withTags(TAGS)
      .analyze();
    expect(results.violations).toEqual([]);
    await reader.close();

    // The owner stops sharing: the link is gone.
    await page.getByRole("button", { name: "Smetti di condividere" }).click();
    await expect(page.getByText("Il link non funziona più.")).toBeVisible();
    // The link is dead: a "no longer shared" screen (noindex), no verdict. Its status
    // is 200 (a page-level notFound() cannot set 404 with cacheComponents, see
    // src/app/global-not-found.tsx), so the test checks what the visitor gets.
    const goneReader = await browser.newContext();
    const gone = await goneReader.newPage();
    await gone.goto(url);
    await expect(
      gone.getByRole("heading", {
        level: 1,
        name: "Questo verdetto non è più condiviso",
      }),
    ).toBeVisible();
    await expect(gone.getByRole("heading", { name: /Rosso/ })).toHaveCount(0);
    await expect(gone.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    await goneReader.close();
    await visitor.close();
  });

  test("the verdict card's share button passes axe once the link is shown", async ({
    page,
    baseURL,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
    });
    await signInInvited(page, baseURL!);
    await checkMenu(page);
    await page.getByRole("button", { name: "Condividi il verdetto" }).click();
    await expect(page.getByLabel("Link del verdetto")).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations).toEqual([]);
  });
});
