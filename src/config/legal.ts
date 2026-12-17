import { brand } from "@/config/brand";

// Facts printed on the legal pages (content/legal/{en,it}/*.md fills them in
// through placeholders). The controller name was given by the founder (D34);
// never change it without the founder.
export const LEGAL = {
  // The lawyer approved the closed-beta texts of 2026-12-17 (D44). Set back to false
  // when the legal texts change materially: the draft banner returns.
  reviewedByLawyer: true,
  controllerName: "Tony Pis",
  contactEmail: brand.supportEmail,
  // ISO date of the last content change, shown on every legal page.
  lastUpdated: "2026-12-17",
} as const;
