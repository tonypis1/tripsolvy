import { describe, expect, it } from "vitest";
import { walkingMinutes } from "@/server/now/walking";

// 1 km due north: 1 / 6371 rad = 0.0089932 degrees of latitude.
const from = { lat: 38.7223, lng: -9.1393 };
const oneKmNorth = { lat: 38.7223 + 0.0089932, lng: -9.1393 };

describe("walkingMinutes", () => {
  it("takes 17 minutes for 1 km at normal pace", () => {
    // 1000 m × 1.3 / 80 m/min = 16.25 → 17.
    expect(walkingMinutes(from, oneKmNorth, "normal")).toBe(17);
  });

  it("is slower for slow and stroller paces", () => {
    expect(walkingMinutes(from, oneKmNorth, "slow")).toBe(22); // 21.67
    expect(walkingMinutes(from, oneKmNorth, "stroller")).toBe(20); // 20.0
  });

  it("is 0 for the same point", () => {
    expect(walkingMinutes(from, from, "normal")).toBe(0);
  });
});
