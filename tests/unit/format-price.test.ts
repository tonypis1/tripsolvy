import { describe, expect, it } from "vitest";
import { formatPrice } from "@/lib/format-price";

// Intl output uses (narrow) no-break spaces; compare with plain spaces.
const n = (s: string) => s.replace(/[  ]/g, " ");

describe("formatPrice", () => {
  it("keeps cents when the amount has them", () => {
    expect(n(formatPrice(499, "en"))).toBe("€4.99");
    expect(n(formatPrice(499, "it"))).toBe("4,99 €");
  });

  it("drops the decimals for whole euros", () => {
    expect(n(formatPrice(3900, "en"))).toBe("€39");
    expect(n(formatPrice(3900, "it"))).toBe("39 €");
  });
});
