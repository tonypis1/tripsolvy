// Legal entries of the footer. The footer renders exactly this list, so an
// entry appears only once its page or feature exists: no link that 404s, no
// dead button.
// - Task 12 added the cookie settings button (consent banner).
// - Task 13 added the legal pages.
// `label` is a key of the "Footer" messages namespace.

export type FooterLabel = "privacy" | "terms" | "cookies" | "cookieSettings";

export type FooterLegalEntry =
  | { kind: "link"; path: `/${string}`; label: FooterLabel }
  // Opens the cookie settings (ConsentBanner listens for data-consent-open).
  | { kind: "consent"; label: FooterLabel };

export const FOOTER_LEGAL_LINKS: readonly FooterLegalEntry[] = [
  { kind: "link", path: "/privacy", label: "privacy" },
  { kind: "link", path: "/terms", label: "terms" },
  { kind: "link", path: "/cookies", label: "cookies" },
  { kind: "consent", label: "cookieSettings" },
];
