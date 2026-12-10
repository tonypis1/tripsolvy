import { describe, expect, it } from "vitest";
import {
  MAX_CANDIDATES,
  filterCandidates,
  paceFor,
  radiusFor,
} from "@/server/now/candidates";
import type { PlaceCandidate } from "@/server/places/types";

const ORIGIN = { lat: 38.7223, lng: -9.1393 };
const METRES_PER_DEGREE_LAT = 111_320;

function place(
  id: string,
  northM: number,
  minutesUntilClose: number | null,
): PlaceCandidate {
  return {
    id,
    name: `Place ${id}`,
    lat: ORIGIN.lat + northM / METRES_PER_DEGREE_LAT,
    lng: ORIGIN.lng,
    types: ["restaurant"],
    cuisine: null,
    minutesUntilClose,
  };
}

describe("radiusFor", () => {
  it("maps energy to 600 / 1200 / 2000 m", () => {
    expect(radiusFor("low", "solo", false)).toBe(600);
    expect(radiusFor("normal", "couple", false)).toBe(1200);
    expect(radiusFor("high", "friends", false)).toBe(2000);
  });

  it("shrinks by 0.7 for a slow group or a stroller, once", () => {
    expect(radiusFor("normal", "slow", false)).toBe(840);
    expect(radiusFor("high", "family", true)).toBe(1400);
    expect(radiusFor("low", "slow", true)).toBe(420);
  });
});

describe("paceFor", () => {
  it("stroller wins over slow, slow over normal", () => {
    expect(paceFor("slow", true)).toBe("stroller");
    expect(paceFor("slow", false)).toBe("slow");
    expect(paceFor("family", false)).toBe("normal");
  });
});

describe("filterCandidates", () => {
  it("drops a place closing in 40 minutes and keeps 45+ and always-open ones", () => {
    const kept = filterCandidates(
      [
        place("closing", 100, 40),
        place("edge", 200, 45),
        place("open", 300, 180),
        place("always", 400, null),
      ],
      ORIGIN,
    );
    expect(kept.map((p) => p.id)).toEqual(["edge", "open", "always"]);
  });

  it("honours a custom minimum", () => {
    const kept = filterCandidates(
      [place("a", 100, 40), place("b", 200, 20)],
      ORIGIN,
      30,
    );
    expect(kept.map((p) => p.id)).toEqual(["a"]);
  });

  it("30 candidates → the 12 nearest, nearest first", () => {
    const all = Array.from({ length: 30 }, (_, i) =>
      place(`p${i}`, (30 - i) * 50, 120),
    );
    const kept = filterCandidates(all, ORIGIN);
    expect(MAX_CANDIDATES).toBe(12);
    expect(kept).toHaveLength(12);
    expect(kept[0]?.id).toBe("p29");
    expect(kept[11]?.id).toBe("p18");
  });

  it("removes duplicate ids", () => {
    const kept = filterCandidates(
      [place("a", 100, 60), place("a", 100, 60), place("b", 200, 60)],
      ORIGIN,
    );
    expect(kept.map((p) => p.id)).toEqual(["a", "b"]);
  });
});
