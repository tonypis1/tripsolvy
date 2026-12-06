// Legal documents: markdown in content/legal/{locale}/{slug}.md, rendered to
// sanitized HTML. The pages are prerendered at build time, so this runs during
// `next build` (and in unit tests), never per request.
//
// Reads are synchronous on purpose: with cacheComponents, uncached async I/O
// would make the page dynamic, while a synchronous read keeps it static.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Marked } from "marked";
import sanitizeHtml from "sanitize-html";
import { brand } from "@/config/brand";
import { LEGAL } from "@/config/legal";
import type { Locale } from "@/i18n/routing";

export const LEGAL_SLUGS = ["privacy", "terms", "cookies"] as const;
export type LegalSlug = (typeof LEGAL_SLUGS)[number];

export type LegalDoc = { title: string; html: string };

// The markdown never holds the brand or the controller literally: these
// placeholders are filled from config, so one edit updates every document.
const PLACEHOLDERS: Record<string, string> = {
  brand: brand.name,
  controllerName: LEGAL.controllerName,
  contactEmail: LEGAL.contactEmail,
  lastUpdated: LEGAL.lastUpdated,
};

function fillPlaceholders(text: string): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = PLACEHOLDERS[key];
    if (value === undefined) {
      throw new Error(`Unknown placeholder ${match} in a legal document`);
    }
    return value;
  });
}

// GFM on (tables for the cookie list, autolinked emails).
const marked = new Marked({ gfm: true, async: false });

// No h1 (the page renders the title as its only h1), no images, no inline
// styles or classes: only the structure prose needs.
const SANITIZE: sanitizeHtml.IOptions = {
  allowedTags: [
    "h2",
    "h3",
    "h4",
    "p",
    "ul",
    "ol",
    "li",
    "strong",
    "em",
    "code",
    "a",
    "br",
    "hr",
    "blockquote",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
  ],
  allowedAttributes: { a: ["href"], th: ["scope"] },
  allowedSchemes: ["https", "mailto"],
  allowProtocolRelative: false,
  transformTags: {
    th: sanitizeHtml.simpleTransform("th", { scope: "col" }),
  },
};

/** Markdown (with placeholders) → sanitized HTML. */
export function renderLegalMarkdown(markdown: string): string {
  const html = marked.parse(fillPlaceholders(markdown)) as string;
  return sanitizeHtml(html, SANITIZE);
}

const contentDir = () => join(process.cwd(), "content", "legal");

export async function getLegalDoc(
  locale: Locale,
  slug: LegalSlug,
): Promise<LegalDoc> {
  const raw = readFileSync(join(contentDir(), locale, `${slug}.md`), "utf8");
  const normalized = raw.replace(/\r\n/g, "\n");
  // The first line is the title ("# ..."); the page renders it as the h1.
  const newline = normalized.indexOf("\n");
  const first = newline === -1 ? normalized : normalized.slice(0, newline);
  if (!first.startsWith("# ")) {
    throw new Error(`content/legal/${locale}/${slug}.md must start with "# "`);
  }
  return {
    title: fillPlaceholders(first.slice(2).trim()),
    html: renderLegalMarkdown(newline === -1 ? "" : normalized.slice(newline)),
  };
}
