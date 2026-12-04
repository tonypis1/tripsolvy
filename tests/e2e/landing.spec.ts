import { expect, test, type Page } from "@playwright/test";
import en from "../../messages/en.json";
import it_ from "../../messages/it.json";

const SECTION_IDS = [
  "how",
  "now",
  "check",
  "vote",
  "coming",
  "pricing",
  "faq",
  "waitlist",
];

// Intl output uses (narrow) no-break spaces; compare with plain spaces.
const normalize = (s: string) => s.replace(/[  ]/g, " ");

async function carouselIndex(page: Page) {
  return page.locator("[data-now-carousel]").getAttribute("data-index");
}

test("Italian hero carries the voice line", async ({ page }) => {
  await page.goto("/it");
  await expect(page.locator("h1")).toContainText("E adesso?");
});

test("English hero carries the voice line", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("h1")).toContainText("What now?");
});

test("first screen names the category, the five cities and 1–3 nights", async ({
  page,
}) => {
  await page.goto("/en");
  const hero = page.locator("section[data-enter]");
  await expect(hero).toContainText(en.Landing.hero.eyebrow);
  for (const city of ["Rome", "Paris", "Barcelona", "Lisbon", "Amsterdam"]) {
    await expect(hero).toContainText(city);
  }
  await expect(hero).toContainText("1–3 nights");
});

test("landing sections exist in the planned order", async ({ page }) => {
  await page.goto("/en");
  const ids = await page
    .locator("main section[id]")
    .evaluateAll((els) => els.map((el) => el.id));
  expect(ids.filter((id) => SECTION_IDS.includes(id))).toEqual(SECTION_IDS);
});

test("Check section states that verdicts are estimates", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("#check")).toContainText(
    en.Landing.check.disclaimer,
  );
});

test("example place card carries a visually hidden example label", async ({
  page,
}) => {
  await page.goto("/en");
  const label = page
    .locator("[data-now-card]")
    .first()
    .locator(".sr-only", { hasText: en.Landing.mock.example });
  await expect(label).toHaveCount(1);
});

test("Now carousel cycles on its own", async ({ page }) => {
  await page.goto("/en");
  await page.mouse.move(0, 0);
  const start = await carouselIndex(page);
  await expect
    .poll(() => carouselIndex(page), { timeout: 5_000 })
    .not.toBe(start);
});

test("hovering the Now carousel pauses it", async ({ page }) => {
  await page.goto("/en");
  const carousel = page.locator("[data-now-carousel]");
  await carousel.scrollIntoViewIfNeeded();
  await carousel.hover();
  const start = await carouselIndex(page);
  await page.waitForTimeout(5_000);
  expect(await carouselIndex(page)).toBe(start);
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("Now carousel shows one card and does not animate", async ({ page }) => {
    await page.goto("/en");
    const carousel = page.locator("[data-now-carousel]");
    await expect(carousel.locator("[data-now-card]:visible")).toHaveCount(1);
    const start = await carouselIndex(page);
    await page.waitForTimeout(5_000);
    expect(await carouselIndex(page)).toBe(start);
    const running = await carousel.evaluate(
      (el) => el.getAnimations({ subtree: true }).length,
    );
    expect(running).toBe(0);
  });
});

test("pricing teaser shows English prices", async ({ page }) => {
  await page.goto("/en");
  const text = normalize(await page.locator("#pricing").innerText());
  for (const price of ["€4.99", "€2.99", "€39"]) {
    expect(text).toContain(price);
  }
});

test("pricing teaser shows Italian prices", async ({ page }) => {
  await page.goto("/it");
  const text = normalize(await page.locator("#pricing").innerText());
  for (const price of ["4,99 €", "2,99 €", "39 €"]) {
    expect(text).toContain(price);
  }
  await expect(page.locator("#check")).toContainText(
    it_.Landing.check.disclaimer,
  );
});

test("no element is rotated or skewed", async ({ page }) => {
  await page.goto("/en");
  await page.waitForTimeout(1_500); // let the hero entrance finish
  const tilted = await page.evaluate(() =>
    [...document.querySelectorAll("*")]
      .filter((el) => {
        const cs = getComputedStyle(el);
        if (cs.rotate && cs.rotate !== "none") return true;
        const m = cs.transform.match(/^matrix\(([^)]+)\)$/);
        if (!m?.[1]) return false;
        const [, b, c] = m[1].split(",").map(Number);
        return Math.abs(b ?? 0) > 1e-6 || Math.abs(c ?? 0) > 1e-6;
      })
      .map((el) => el.outerHTML.slice(0, 80)),
  );
  expect(tilted).toEqual([]);
});

test("photo credits sit in the footer", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("footer [data-photo-credits]")).toContainText(
    en.Landing.photos.via,
  );
});
