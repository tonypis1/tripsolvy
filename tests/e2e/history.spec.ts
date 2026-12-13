import { expect, test, type Page } from "@playwright/test";

// History and the home savings counter (stub auth, scripted AI; see check.spec.ts for
// the setup). Each test is its own signed-in, invited stub user.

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
      value: `e2e_history_${process.pid}_${Date.now()}_${users}`,
      url: baseURL,
    },
  ]);
  const created = await page.request.post("/api/test/invites");
  const { code } = (await created.json()) as { code: string };
  await page.goto(`/it/invite/${code}`);
  await expect(page).toHaveURL(/\/it\/app$/);
}

async function checkIn(page: Page, city: "rome" | "paris") {
  await page.goto("/it/app/check");
  await expect(page.locator("a[data-ready]").first()).toBeAttached();
  await page.getByLabel("Scatta o scegli una foto").setInputFiles(MENU);
  await page.getByLabel("Città", { exact: true }).selectOption(city);
  await page.getByRole("button", { name: "Controlla questa foto" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: /Rosso/ }),
  ).toBeVisible();
  // The savings line links to the explainer.
  await expect(
    page.getByRole("link", { name: "Come lo calcoliamo" }),
  ).toBeVisible();
}

/** "2,50 €" → 2.5 */
const euros = (text: string) =>
  Number(
    (text.match(/[\d.,]+/)?.[0] ?? "0").replace(/\./g, "").replace(",", "."),
  );

test.describe("History (stub, scripted AI)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("groups requests by city in Italian, matches the home counter, and deletes all", async ({
    page,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await page.route("**/api/check", (route) =>
      route.continue({
        headers: {
          ...route.request().headers(),
          "x-test-ai-script": "menu_ok",
        },
      }),
    );
    await checkIn(page, "rome");
    await checkIn(page, "paris");

    await page.goto("/it/app/history");
    await expect(
      page.getByRole("heading", { level: 1, name: "La tua cronologia" }),
    ).toBeVisible();
    const trips = page.getByRole("heading", { level: 2 });
    // Newest trip first.
    await expect(trips.nth(0)).toHaveText(/^Parigi, dal /);
    await expect(trips.nth(1)).toHaveText(/^Roma, dal /);
    await expect(page.getByTestId("history-item")).toHaveCount(2);
    const saved = await page
      .getByTestId("history-item")
      .getByText(/potenzialmente risparmiati/)
      .allTextContents();
    const total = saved.reduce((sum, text) => sum + euros(text), 0);

    await page.goto("/it/app");
    const counter = page.getByTestId("savings-euros");
    await expect(counter).toBeVisible();
    expect(euros((await counter.textContent()) ?? "")).toBeCloseTo(total, 2);
    await expect(page.getByTestId("savings-minutes")).toHaveText(
      "0 minuti risparmiati",
    );

    await page.goto("/it/app/history");
    await page
      .getByRole("button", { name: "Elimina tutta la cronologia" })
      .click();
    await page.getByRole("button", { name: "Sì, elimina tutto" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "La tua cronologia è stata eliminata.",
    );
    await expect(
      page.getByText("Ancora niente qui.", { exact: false }),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("history-item")).toHaveCount(0);

    await page.goto("/it/app");
    await expect(page.getByTestId("savings-euros")).toHaveText(
      /^0\s€ potenzialmente risparmiati$/,
    );
  });

  test("deletes one item; another user cannot delete it", async ({
    page,
    browser,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await page.route("**/api/check", (route) =>
      route.continue({
        headers: {
          ...route.request().headers(),
          "x-test-ai-script": "menu_ok",
        },
      }),
    );
    await checkIn(page, "rome");
    await page.goto("/it/app/history");
    await expect(page.getByTestId("history-item")).toHaveCount(1);

    // Someone else's id answers 404 and deletes nothing.
    const id = await page
      .getByTestId("history-item")
      .getAttribute("data-request-id");
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await signInInvited(otherPage, baseURL!);
    const refused = await otherPage.request.delete(`/api/history/${id}`);
    expect(refused.status()).toBe(404);
    await other.close();

    await page
      .getByRole("button", { name: /^Elimina questo Check del / })
      .click();
    await expect(page.getByRole("status")).toHaveText("Eliminato.");
    await expect(page.getByTestId("history-item")).toHaveCount(0);
  });
});
