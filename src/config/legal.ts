import { brand } from "@/config/brand";

// Facts printed on the legal pages (content/legal/{en,it}/*.md fills them in
// through placeholders). The controller name was given by the founder (D34);
// never change it without the founder.
export const LEGAL = {
  // Flip to true only when the founder confirms the lawyer's approval: until
  // then every legal page shows the draft banner and go-live is blocked.
  reviewedByLawyer: false,
  controllerName: "Tony Pis",
  contactEmail: brand.supportEmail,
  // ISO date of the last content change, shown on every legal page.
  lastUpdated: "2026-12-06",
} as const;
