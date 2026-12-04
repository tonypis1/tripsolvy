import { describe, expect, it } from "vitest";
import { FREE_TIER, PRICES } from "@/config/pricing";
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

  it("formats every MVP price for both locales", () => {
    expect(n(formatPrice(PRICES.checkPack.cents, "en"))).toBe("€2.99");
    expect(n(formatPrice(PRICES.checkPack.cents, "it"))).toBe("2,99 €");
    expect(n(formatPrice(PRICES.groupPass.cents, "en"))).toBe("€12.99");
    expect(n(formatPrice(PRICES.groupPass.cents, "it"))).toBe("12,99 €");
  });
});

describe("pricing config", () => {
  it("matches the decided prices (D9, D17, D18) and free tier (D9b)", () => {
    expect(PRICES).toEqual({
      tripPass: { cents: 499, hours: 72 },
      checkPack: { cents: 299, scans: 5 },
      annual: { cents: 3900 },
      groupPass: { cents: 1299, people: 8, availableWithVote: true },
    });
    expect(FREE_TIER).toEqual({ now: 3, check: 3, anonymousFirst: 1 });
  });
});
