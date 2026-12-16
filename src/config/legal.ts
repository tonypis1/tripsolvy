import { brand } from "@/config/brand";

// Facts printed on the legal pages (content/legal/{en,it}/*.md fills them in
// through placeholders). The controller name was given by the founder (D34);
// never change it without the founder.
export const LEGAL = {
  // False while the lawyer has not approved the current texts: every legal page shows
  // the draft banner. The Phase 1 texts were approved (D35); the closed-beta texts of
  // 2026-12-16 are waiting for the review.
  reviewedByLawyer: false,
  controllerName: "Tony Pis",
  contactEmail: brand.supportEmail,
  // ISO date of the last content change, shown on every legal page.
  lastUpdated: "2026-12-16",
} as const;
