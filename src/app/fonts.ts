import { Bricolage_Grotesque, Figtree } from "next/font/google";

// Single source for the brand fonts: both the locale layout and the root
// 404 (which has its own <html>) use `fontVariables` via RootDocument.
const heading = Bricolage_Grotesque({
  variable: "--font-heading",
  subsets: ["latin", "latin-ext"],
  weight: ["700", "800"],
  display: "swap",
});

const body = Figtree({
  variable: "--font-body",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const fontVariables = `${heading.variable} ${body.variable}`;
