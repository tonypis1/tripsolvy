import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

// The account page (Task 21) with the auth stub: settings save on change, the data
// download is a JSON file, and deleting the account (typed confirmation) signs the
// user out, so the app asks to sign in again.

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
      value: `e2e_account_${process.pid}_${Date.now()}_${users}`,
      url: baseURL,
    },
  ]);
  const created = await page.request.post("/api/test/invites");
  const { code } = (await created.json()) as { code: string };
  await page.goto(`/it/invite/${code}`);
  await expect(page).toHaveURL(/\/it\/app$/);
}

async function waitForSettings(page: Page) {
  await expect(page.locator("[data-hydrated]")).toBeAttached({
    timeout: 15_000,
  });
}

test.describe("account (stub)", () => {
  test("settings save, the data download is JSON, and deletion signs out", async ({
    page,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await page.getByRole("link", { name: "Account", exact: true }).click();
    await expect(page).toHaveURL(/\/it\/app\/account$/);
    await waitForSettings(page);
    await expect(
      page.getByRole("heading", { level: 1, name: "Il tuo account" }),
    ).toBeVisible();

    const reminders = page.getByRole("checkbox", {
      name: "Scrivimi 6 ore prima che scada il mio Trip Pass",
    });
    await expect(reminders).toBeChecked();
    await reminders.uncheck();
    await expect(page.getByText("Salvato.")).toBeVisible();
    await page.reload();
    await waitForSettings(page);
    await expect(reminders).not.toBeChecked();

    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Scarica i miei dati" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(
      /^account-export-\d{4}-\d{2}-\d{2}\.json$/,
    );
    const data = JSON.parse(await readFile(await file.path(), "utf8")) as {
      account: { locale: string; passReminders: boolean };
    };
    expect(data.account.locale).toBe("it");
    expect(data.account.passReminders).toBe(false);

    const confirm = page.getByLabel("Scrivi ELIMINA per confermare");
    await confirm.fill("elimina");
    await page.getByRole("button", { name: "Elimina il mio account" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "ELIMINA" }),
    ).toHaveText("Scrivi esattamente ELIMINA per confermare.");
    await confirm.fill("ELIMINA");
    await page.getByRole("button", { name: "Elimina il mio account" }).click();
    await expect(page).toHaveURL(/\/it$/);

    await page.goto("/it/app");
    await expect(page).toHaveURL(/\/it\/sign-in$/);
  });

  test("an anonymous visitor is asked to create an account", async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({
      "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
    });
    const created = await page.request.post("/api/test/invites");
    const { code } = (await created.json()) as { code: string };
    await page.goto(`/it/invite/${code}`);
    await expect(page).toHaveURL(/\/it\/invite\/start$/);
    await page.getByRole("button", { name: "Inizia" }).click();
    await expect(page).toHaveURL(/\/it\/app$/);
    await page.goto("/it/app/account");
    await expect(
      page.getByText(
        "Crea un account per avere impostazioni e dati da gestire.",
      ),
    ).toBeVisible({ timeout: 15_000 });
  });
});
