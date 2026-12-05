import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Runs against the local server with EMAIL_TRANSPORT=log and the local PGlite
// database (playwright.config.ts). Every test uses its own address and client IP
// (x-forwarded-for) so the per-email and per-IP rate limits never interfere.

type LoggedEmail = {
  to: string;
  subject: string;
  html: string;
  confirmUrl: string;
  unsubscribeUrl: string;
};

// The first submit after a fresh start also boots the local PGlite database.
const SUBMIT_TIMEOUT = 20_000;

const LOG_FILE = path.join(process.cwd(), ".tmp", "emails.jsonl");

async function emailsTo(address: string): Promise<LoggedEmail[]> {
  let raw = "";
  try {
    raw = await readFile(LOG_FILE, "utf8");
  } catch {
    return [];
  }
  return raw
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as LoggedEmail)
    .filter((email) => email.to === address);
}

async function latestEmailTo(address: string): Promise<LoggedEmail> {
  await expect
    .poll(async () => (await emailsTo(address)).length, { timeout: 15_000 })
    .toBeGreaterThan(0);
  return (await emailsTo(address)).at(-1)!;
}

let counter = 0;
function uniqueAddress(testInfo: { project: { name: string } }) {
  counter += 1;
  const id = `${Date.now()}-${process.pid}-${counter}-${testInfo.project.name}`;
  return `e2e-${id}@example.com`;
}

function randomIp() {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

async function useOwnIp(page: Page) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
}

// Interactions that rely on React (focus, disabled-while-pending) must wait for
// hydration: the language switcher's links carry data-ready once hydrated.
async function waitForHydration(page: Page) {
  await expect(page.locator("a[data-ready]").first()).toBeAttached();
}

const COPY = {
  it: {
    email: "La tua email",
    city: "Prossima città",
    party: "Con chi viaggi",
    consent: /Mandami l'email di conferma/,
    submit: "Entra in lista",
    success: /Controlla la posta/,
    consentError: /Spunta la casella/,
    confirmed: /ci sei/i,
    already: /sei già in lista/i,
    unsubscribePrompt: /Vuoi uscire dalla lista/i,
    unsubscribeButton: "Esci dalla lista e cancella i miei dati",
    unsubscribed: /sei fuori dalla lista/i,
    invalid: /questo link non funziona/i,
  },
  en: {
    email: "Your email",
    city: "Next city",
    party: "Who you travel with",
    consent: /Send me the confirmation email/,
    submit: "Join the waitlist",
    success: /Check your inbox/,
    consentError: /Tick the box/,
    confirmed: /you're in/i,
    already: /already on the list/i,
    unsubscribePrompt: /Leave the waitlist/i,
    unsubscribeButton: "Leave the list and delete my data",
    unsubscribed: /off the list/i,
    invalid: /this link doesn't work/i,
  },
} as const;

async function fillForm(
  page: Page,
  locale: "en" | "it",
  address: string,
  { consent = true } = {},
) {
  const copy = COPY[locale];
  const form = page.locator("#waitlist form");
  await form.getByLabel(copy.email).fill(address);
  await form.getByLabel(copy.city).selectOption("rome");
  await form.getByLabel(copy.party).selectOption("couple");
  if (consent) await form.getByLabel(copy.consent).check();
  return form;
}

test.describe("waitlist", () => {
  test("Italian visitor: sign up, confirm, confirm again, unsubscribe, link dead", async ({
    page,
  }, testInfo) => {
    await useOwnIp(page);
    const address = uniqueAddress(testInfo);
    const copy = COPY.it;

    await page.goto("/it#waitlist");
    await waitForHydration(page);
    const form = await fillForm(page, "it", address);
    await form.getByRole("button", { name: copy.submit }).click();
    await expect(page.locator("#waitlist").getByRole("status")).toContainText(
      copy.success,
      {
        timeout: SUBMIT_TIMEOUT,
      },
    );

    const email = await latestEmailTo(address);
    expect(email.subject).toContain("Conferma");
    expect(email.html).toContain('lang="it"');
    expect(email.html).toContain("48 ore");
    expect(email.confirmUrl).toContain("/it/waitlist/confirm?token=");

    let response = await page.goto(email.confirmUrl);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      copy.confirmed,
    );

    response = await page.goto(email.confirmUrl);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      copy.already,
    );

    response = await page.goto(email.unsubscribeUrl);
    expect(response?.status()).toBe(200);
    // Opening the link alone must not unsubscribe (link scanners): a button does.
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      copy.unsubscribePrompt,
    );
    await waitForHydration(page);
    await page.getByRole("button", { name: copy.unsubscribeButton }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      copy.unsubscribed,
    );

    response = await page.goto(email.confirmUrl);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      copy.invalid,
    );
  });

  test("a tampered or missing token shows the invalid page, never a 500", async ({
    page,
  }) => {
    for (const url of [
      "/en/waitlist/confirm?token=nope",
      "/en/waitlist/confirm",
      `/en/waitlist/confirm?token=${"A".repeat(43)}`,
      "/en/waitlist/unsubscribe?token=nope",
      `/en/waitlist/unsubscribe?token=${"A".repeat(43)}`,
    ]) {
      const response = await page.goto(url);
      expect(response?.status(), url).toBe(200);
      if (url.includes("unsubscribe") && url.includes("AAAA")) {
        await waitForHydration(page);
        await page
          .getByRole("button", { name: COPY.en.unsubscribeButton })
          .click();
      }
      await expect(page.getByRole("heading", { level: 1 }), url).toContainText(
        COPY.en.invalid,
      );
    }
  });

  test("missing consent shows the Italian error under the checkbox, linked and focused", async ({
    page,
  }, testInfo) => {
    await useOwnIp(page);
    await page.goto("/it#waitlist");
    await waitForHydration(page);
    const form = await fillForm(page, "it", uniqueAddress(testInfo), {
      consent: false,
    });
    await form.getByRole("button", { name: COPY.it.submit }).click();

    const checkbox = form.getByLabel(COPY.it.consent);
    await expect(checkbox).toHaveAttribute("aria-invalid", "true");
    const describedBy = await checkbox.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    const error = page.locator(`[id="${describedBy!.split(" ")[0]}"]`);
    await expect(error).toContainText(COPY.it.consentError);
    await expect(checkbox).toBeFocused();
    // The typed email survives the error.
    await expect(form.getByLabel(COPY.it.email)).not.toHaveValue("");
  });

  test("double-clicking submit sends exactly one email", async ({
    page,
  }, testInfo) => {
    await useOwnIp(page);
    const address = uniqueAddress(testInfo);
    await page.goto("/en#waitlist");
    await waitForHydration(page);
    const form = await fillForm(page, "en", address);
    await form.getByRole("button", { name: COPY.en.submit }).dblclick();
    await expect(page.locator("#waitlist").getByRole("status")).toContainText(
      COPY.en.success,
      { timeout: SUBMIT_TIMEOUT },
    );
    await latestEmailTo(address);
    // Give a possible second (deferred) send time to land before counting.
    await page.waitForTimeout(1500);
    expect(await emailsTo(address)).toHaveLength(1);
  });
});

test.describe("waitlist without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the form still submits and shows the success state", async ({
    page,
  }, testInfo) => {
    await useOwnIp(page);
    const address = uniqueAddress(testInfo);
    await page.goto("/en#waitlist");
    const form = await fillForm(page, "en", address);
    await form.getByRole("button", { name: COPY.en.submit }).click();
    await expect(page.getByText(COPY.en.success)).toBeVisible({
      timeout: SUBMIT_TIMEOUT,
    });
    const email = await latestEmailTo(address);
    expect(email.confirmUrl).toContain("/en/waitlist/confirm?token=");
  });
});
