import { describe, expect, it } from "vitest";
import { CITY_CODES, hasPriceRef } from "@/config/cities";
import { CityRef } from "@/server/pricing-ref/schema";
import { getCityRef } from "@/server/pricing-ref/load";
import { toEur } from "@/server/pricing-ref/fx";

const CITIES = CITY_CODES.filter(hasPriceRef);
const TODAY = new Date("2026-12-08T00:00:00Z");
const MAX_AGE_MS = 366 * 24 * 60 * 60 * 1000;

// Keys every city must carry. A local equivalent is allowed only when listed
// here with the reason.
const REQUIRED_KEYS = [
  "espresso_bar",
  "cappuccino_bar",
  "water_bottle_restaurant",
];
const LOCAL_EQUIVALENT: Record<string, Record<string, string>> = {
  // Amsterdam: the only sourced coffee price is a generic "cup of coffee at a
  // café" (the source does not price espresso separately), so the item is
  // named coffee_cafe instead of claiming it is an espresso price.
  amsterdam: { espresso_bar: "coffee_cafe" },
};

describe("reference prices", () => {
  it.each(CITIES)("%s parses against the schema", (city) => {
    const ref = getCityRef(city);
    expect(CityRef.safeParse(ref).success).toBe(true);
    expect(ref.city).toBe(city);
    expect(ref.items.length).toBeGreaterThanOrEqual(30);
    expect(ref.items.length).toBeLessThanOrEqual(60);
  });

  it.each(CITIES)("%s has coherent ranges and fresh dates", (city) => {
    const ref = getCityRef(city);
    for (const item of ref.items) {
      expect(item.minEur, item.key).toBeGreaterThan(0);
      expect(item.minEur, item.key).toBeLessThanOrEqual(item.maxEur);
      expect(
        TODAY.getTime() - Date.parse(item.checkedAt),
        item.key,
      ).toBeLessThan(MAX_AGE_MS);
      expect(item.key, item.key).toMatch(/^[a-z0-9]+(_[a-z0-9]+)*$/);
    }
    expect(TODAY.getTime() - Date.parse(ref.taxi.checkedAt)).toBeLessThan(
      MAX_AGE_MS,
    );
  });

  it.each(CITIES)("%s has unique keys", (city) => {
    const keys = getCityRef(city).items.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(CITIES)("%s has the required keys", (city) => {
    const keys = new Set(getCityRef(city).items.map((i) => i.key));
    for (const required of REQUIRED_KEYS) {
      const key = LOCAL_EQUIVALENT[city]?.[required] ?? required;
      expect(keys.has(key), `${city} missing ${key}`).toBe(true);
    }
  });

  it.each(CITIES)("%s has a plausible taxi tariff", (city) => {
    const { taxi } = getCityRef(city);
    expect(taxi.flagFallEur).toBeGreaterThan(0);
    expect(taxi.perKmEur).toBeGreaterThan(0);
    // null = night tariffs not modelled; a modelled surcharge is a real amount (never a
    // 0 that would read as "no night surcharge").
    if (taxi.nightSurchargeEur !== null) {
      expect(taxi.nightSurchargeEur).toBeGreaterThan(0);
    }
  });

  it.each(["paris", "barcelona", "lisbon", "amsterdam", "strasbourg"] as const)(
    "%s does not model night tariffs (null, not 0)",
    (city) => {
      expect(getCityRef(city).taxi.nightSurchargeEur).toBeNull();
    },
  );
});

describe("shared keys", () => {
  // The same thing uses the same key in every city (local detail lives in the
  // label and unit), so the Check service can compare across cities.
  const SHARED_KEYS = [
    "transit_single",
    "meal_inexpensive_restaurant",
    "meal_midrange_two_people",
    "beer_draft_restaurant",
    "soft_drink_restaurant",
    "wine_bottle_supermarket",
    "water_bottle_supermarket",
    "fast_food_combo",
  ];

  it.each(CITIES)("%s carries the shared keys", (city) => {
    const keys = new Set(getCityRef(city).items.map((i) => i.key));
    for (const key of SHARED_KEYS) {
      expect(keys.has(key), `${city} missing ${key}`).toBe(true);
    }
  });
});

describe("toEur", () => {
  it("returns EUR unchanged", () => {
    expect(toEur(10, "EUR")?.eur).toBe(10);
  });

  it("converts known currencies and reports the rate date", () => {
    for (const currency of ["GBP", "USD", "CHF", "DKK"]) {
      const result = toEur(100, currency);
      expect(result, currency).not.toBeNull();
      expect(result?.eur).toBeGreaterThan(0);
      expect(result?.rateDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("is case-insensitive and returns null for unknown currencies", () => {
    expect(toEur(10, "usd")).not.toBeNull();
    expect(toEur(10, "XYZ")).toBeNull();
  });
});
