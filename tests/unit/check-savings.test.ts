import { describe, expect, it } from "vitest";
import { potentialSavings } from "@/server/check/savings";

describe("potentialSavings", () => {
  it("is max(0, asked - top of range) on a red verdict", () => {
    expect(potentialSavings("red", [{ asked: 8, range: [1.2, 2] }])).toBe(6);
  });

  it("is 0 on a green verdict", () => {
    expect(potentialSavings("green", [{ asked: 8, range: [1.2, 2] }])).toBe(0);
  });

  it("sums over items on yellow, ignoring items within or under the range", () => {
    expect(
      potentialSavings("yellow", [
        { asked: 5, range: [2, 3] }, // +2
        { asked: 2.5, range: [2, 3] }, // in range: 0
        { asked: 1, range: [2, 3] }, // under range: 0, never negative
        { asked: 14, range: [9, 12] }, // +2
      ]),
    ).toBe(4);
  });

  it("rounds the total to the nearest 0.5 €", () => {
    expect(potentialSavings("red", [{ asked: 3.2, range: [1, 2] }])).toBe(1);
    expect(potentialSavings("red", [{ asked: 3.3, range: [1, 2] }])).toBe(1.5);
    expect(potentialSavings("red", [{ asked: 3.8, range: [1, 2] }])).toBe(2);
  });

  it("is 0 with no items", () => {
    expect(potentialSavings("red", [])).toBe(0);
  });
});
