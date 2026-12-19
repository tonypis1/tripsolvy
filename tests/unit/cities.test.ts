import { describe, expect, it } from "vitest";
import {
  CITY_CODES,
  hasPriceRef,
  LAUNCH_CITIES,
  nearestLaunchCity,
} from "@/config/cities";
import { WAITLIST_CITIES } from "@/server/db/schema";

describe("cities", () => {
  it("keeps the waitlist city list identical to the city codes", () => {
    expect([...WAITLIST_CITIES]).toEqual([...CITY_CODES]);
  });

  it("has coordinates and a time zone for every launch city", () => {
    for (const city of Object.values(LAUNCH_CITIES)) {
      expect(city.timeZone).toMatch(/^Europe\//);
      expect(Math.abs(city.lat)).toBeLessThan(90);
    }
    expect(Object.keys(LAUNCH_CITIES)).toHaveLength(CITY_CODES.length - 1);
  });

  it("maps a point in Lisbon to lisbon", () => {
    expect(nearestLaunchCity(38.7223, -9.1393)).toBe("lisbon");
  });

  it("maps a point a few km from a launch city to that city", () => {
    expect(nearestLaunchCity(48.87, 2.35)).toBe("paris");
  });

  it("maps a point about 80 km from Rome to other", () => {
    // 0.72 degrees of latitude is about 80 km.
    expect(nearestLaunchCity(41.9028 + 0.72, 12.4964)).toBe("other");
  });

  it("maps Petite France to strasbourg and Petite Venise to colmar", () => {
    // About 65 km apart: each keeps its own city.
    expect(nearestLaunchCity(48.5806, 7.7404)).toBe("strasbourg");
    expect(nearestLaunchCity(48.0738, 7.3594)).toBe("colmar");
  });

  it("has reference prices everywhere except colmar and other", () => {
    expect(hasPriceRef("strasbourg")).toBe(true);
    expect(hasPriceRef("rome")).toBe(true);
    expect(hasPriceRef("colmar")).toBe(false);
    expect(hasPriceRef("other")).toBe(false);
  });
});
