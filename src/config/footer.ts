// Legal entries of the footer. The footer renders exactly this list, so it
// stays empty until the pages exist: no link that 404s, no dead button.
// - Task 13 adds the pages: { kind: "link", path: "/privacy", label: "privacy" },
//   then "/terms" and "/cookies".
// - Task 12 adds the consent banner: { kind: "consent", label: "cookieSettings" }.
// `label` is a key of the "Footer" messages namespace.

export type FooterLabel = "privacy" | "terms" | "cookies" | "cookieSettings";

export type FooterLegalEntry =
  | { kind: "link"; path: `/${string}`; label: FooterLabel }
  // Reopens the cookie consent banner (wired by the consent task).
  | { kind: "consent"; label: FooterLabel };

export const FOOTER_LEGAL_LINKS: readonly FooterLegalEntry[] = [];
