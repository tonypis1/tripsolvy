import { describe, expect, it } from "vitest";
import { FOOTER_LEGAL_LINKS } from "@/config/footer";

describe("FOOTER_LEGAL_LINKS", () => {
  it("is empty until the legal pages and consent banner ship (Tasks 12/13)", () => {
    // Nothing in the footer may point to a page that 404s or open a banner
    // that does not exist yet. Add entries when those pages ship.
    expect(FOOTER_LEGAL_LINKS).toEqual([]);
  });
});
