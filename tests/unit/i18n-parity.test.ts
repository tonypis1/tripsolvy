import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import it_ from "../../messages/it.json";

function collect(
  node: unknown,
  prefix = "",
  out: Record<string, unknown> = {},
): Record<string, unknown> {
  if (node !== null && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      collect(v, prefix ? `${prefix}.${k}` : k, out);
    }
  } else {
    out[prefix] = node;
  }
  return out;
}

const enFlat = collect(en);
const itFlat = collect(it_);

describe("message parity", () => {
  it("has the same keys in en and it", () => {
    expect(Object.keys(itFlat).sort()).toEqual(Object.keys(enFlat).sort());
  });

  it("has only non-empty string values", () => {
    for (const flat of [enFlat, itFlat]) {
      for (const value of Object.values(flat)) {
        expect(typeof value).toBe("string");
        expect((value as string).trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("has the expected keys", () => {
    expect(Object.keys(enFlat).sort()).toEqual([
      "Footer.contact",
      "Footer.cookieSettings",
      "Footer.cookies",
      "Footer.legal",
      "Footer.privacy",
      "Footer.terms",
      "Home.tagline",
      "Home.title",
      "Language.en",
      "Language.it",
      "Language.label",
      "Metadata.description",
      "Metadata.title",
      "Nav.cta",
      "Nav.faq",
      "Nav.home",
      "Nav.main",
      "Nav.pricing",
      "Nav.skip",
      "NotFound.description",
      "NotFound.title",
      "Pricing.title",
      "Theme.dark",
      "Theme.label",
      "Theme.light",
      "Theme.system",
    ]);
  });

  it("keeps the {brand} placeholder in every locale", () => {
    for (const [key, value] of Object.entries(enFlat)) {
      if ((value as string).includes("{brand}")) {
        expect(itFlat[key]).toContain("{brand}");
      }
    }
  });
});
