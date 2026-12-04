import { expect, test } from "@playwright/test";

// Intl output uses (narrow) no-break spaces; compare with plain spaces.
const normalize = (s: string) => s.replace(/[  ]/g, " ");

const PRICE_TEXT = {
  en: ["€4.99", "€2.99", "€39", "€12.99"],
  it: ["4,99 €", "2,99 €", "39 €", "12,99 €"],
} as const;

const PRICING_NOTES = {
  en: {
    vote: /arrives with Vote/i,
    beta: /payments open with the beta/i,
    vat: /VAT/,
    free: /3 Now and 3 Check/,
  },
  it: {
    vote: /arriva con Vote/i,
    beta: /i pagamenti aprono con la beta/i,
    vat: /IVA/,
    free: /3 Now e 3 Check/,
  },
} as const;

const ESTIMATE = { en: /estimate/i, it: /stima/i } as const;

// TODO(Task 11): update when the waitlist form exists.
const JOIN_ANSWER = {
  en: /sign-up form opens on the home page soon/i,
  it: /il modulo di iscrizione sarà presto disponibile nella home page/i,
} as const;

const TITLES = {
  en: { pricing: /^Prices — /, faq: /^FAQ — / },
  it: { pricing: /^Prezzi — /, faq: /^FAQ — / },
} as const;

const PLAN_NAMES = {
  en: ["Trip Pass", "Check Pack", "Annual"],
  it: ["Trip Pass", "Check Pack", "Annuale"],
} as const;

for (const locale of ["en", "it"] as const) {
  test.describe(`/${locale}`, () => {
    test("pricing page lists every price from the price config", async ({
      page,
    }) => {
      const response = await page.goto(`/${locale}/pricing`);
      expect(response?.status()).toBe(200);
      await expect(page).toHaveTitle(TITLES[locale].pricing);
      await expect(page.locator("h1")).toHaveCount(1);
      const text = normalize(await page.locator("main").innerText());
      for (const price of PRICE_TEXT[locale]) {
        expect(text).toContain(price);
      }
    });

    test("pricing page headings are sequential and name each plan", async ({
      page,
    }) => {
      await page.goto(`/${locale}/pricing`);
      const levels = await page
        .locator("main :is(h1, h2, h3, h4, h5, h6)")
        .evaluateAll((els) => els.map((el) => Number(el.tagName.slice(1))));
      expect(levels[0]).toBe(1);
      for (let i = 1; i < levels.length; i++) {
        const prev = levels[i - 1] ?? 1;
        expect(levels[i] ?? 0, `heading ${i}`).toBeLessThanOrEqual(prev + 1);
      }
      for (const name of PLAN_NAMES[locale]) {
        await expect(
          page.getByRole("heading", { name, exact: true }),
        ).toHaveCount(1);
      }
    });

    test("pricing page states the Group Pass, beta, VAT and free-tier notes", async ({
      page,
    }) => {
      await page.goto(`/${locale}/pricing`);
      const main = page.locator("main");
      const notes = PRICING_NOTES[locale];
      await expect(main).toContainText(notes.vote);
      await expect(main).toContainText(notes.beta);
      await expect(main).toContainText(notes.vat);
      await expect(main).toContainText(notes.free);
    });

    test("pricing page offers no checkout and points to the waitlist", async ({
      page,
    }) => {
      await page.goto(`/${locale}/pricing`);
      await expect(page.locator("main form")).toHaveCount(0);
      await expect(
        page.locator(`main a[href="/${locale}#waitlist"]`).first(),
      ).toBeVisible();
    });

    test("FAQ lists about ten questions in details/summary, each answered", async ({
      page,
    }) => {
      const response = await page.goto(`/${locale}/faq`);
      expect(response?.status()).toBe(200);
      await expect(page).toHaveTitle(TITLES[locale].faq);
      await expect(page.locator("h1")).toHaveCount(1);
      const items = page.locator("main details");
      const count = await items.count();
      expect(count).toBeGreaterThanOrEqual(9);
      expect(count).toBeLessThanOrEqual(12);
      for (let i = 0; i < count; i++) {
        const item = items.nth(i);
        const question = (await item.locator("summary").innerText()).trim();
        expect(question.length).toBeGreaterThan(0);
        const answer = await item.evaluate((el) =>
          Array.from(el.children)
            .filter((child) => child.tagName !== "SUMMARY")
            .map((child) => child.textContent ?? "")
            .join(" ")
            .trim(),
        );
        expect(answer.length).toBeGreaterThan(0);
      }
    });

    test("FAQ answer about Check says verdicts are estimates", async ({
      page,
    }) => {
      await page.goto(`/${locale}/faq`);
      const check = page.locator("#faq-check");
      await expect(check).toContainText(ESTIMATE[locale]);
    });

    test("FAQ answer about joining does not promise a form that is not there yet", async ({
      page,
    }) => {
      await page.goto(`/${locale}/faq`);
      await expect(page.locator("#faq-join")).toContainText(
        JOIN_ANSWER[locale],
      );
    });

    test("landing FAQ teaser links to the FAQ page", async ({ page }) => {
      await page.goto(`/${locale}`);
      const link = page.locator(`#faq a[href="/${locale}/faq"]`);
      await expect(link).toBeVisible();
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/faq$`));
      await expect(page.locator("main details").first()).toBeVisible();
    });
  });
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("FAQ answers open natively", async ({ page }) => {
    await page.goto("/en/faq");
    const first = page.locator("main details").first();
    await expect(first).not.toHaveAttribute("open", "");
    await first.locator("summary").click();
    await expect(first).toHaveAttribute("open", "");
    await expect(first).toContainText(/\S/);
  });
});
