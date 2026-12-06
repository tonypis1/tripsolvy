import { describe, expect, it } from "vitest";
import { FOOTER_LEGAL_LINKS } from "@/config/footer";

describe("FOOTER_LEGAL_LINKS", () => {
  it("lists only what exists: the cookie settings button until Task 13", () => {
    // Nothing in the footer may point to a page that 404s. The consent banner
    // (Task 12) exists, so its settings button is listed; add the legal pages
    // when they ship.
    expect(FOOTER_LEGAL_LINKS).toEqual([
      { kind: "consent", label: "cookieSettings" },
    ]);
  });
});
