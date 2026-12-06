import { describe, expect, it } from "vitest";
import { FOOTER_LEGAL_LINKS } from "@/config/footer";

describe("FOOTER_LEGAL_LINKS", () => {
  it("lists the legal pages and the cookie settings button", () => {
    // Nothing in the footer may point to a page that 404s: every entry exists
    // (legal pages from Task 13, consent banner from Task 12).
    expect(FOOTER_LEGAL_LINKS).toEqual([
      { kind: "link", path: "/privacy", label: "privacy" },
      { kind: "link", path: "/terms", label: "terms" },
      { kind: "link", path: "/cookies", label: "cookies" },
      { kind: "consent", label: "cookieSettings" },
    ]);
  });
});
