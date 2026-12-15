import { Bricolage_Grotesque, Figtree } from "next/font/google";

// Single source for the brand fonts: both the locale layout and the root
// 404 (which has its own <html>) use `fontVariables` via RootDocument.
//
// `subsets` only picks what is preloaded: "latin" covers English and Italian. The
// browser still fetches the other subsets (latin-ext: ă, ł, č...) when a page shows
// such a letter, for example in a place name. Preloading them too cost every page
// 31 KB, in competition with the landing hero photo.
const heading = Bricolage_Grotesque({
  variable: "--font-heading-face",
  subsets: ["latin"],
  weight: ["700", "800"],
  display: "swap",
});

const body = Figtree({
  variable: "--font-body-face",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const fontVariables = `${heading.variable} ${body.variable}`;
