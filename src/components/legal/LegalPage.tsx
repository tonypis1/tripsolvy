import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { DraftBanner } from "@/components/legal/DraftBanner";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { serverEnv } from "@/env/server";
import { routing } from "@/i18n/routing";
import { getLegalDoc, type LegalSlug } from "@/lib/legal";
import { buildMetadata } from "@/lib/seo";
import { getSiteUrl } from "@/lib/site-url";

type Params = Promise<{ locale: string }>;

export async function legalMetadata(
  params: Params,
  slug: LegalSlug,
): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const [doc, t] = await Promise.all([
    getLegalDoc(locale, slug),
    getTranslations({ locale, namespace: "Legal" }),
  ]);
  return buildMetadata({
    locale,
    path: `/${slug}`,
    title: `${doc.title} — ${brand.name}`,
    description: t(`meta.${slug}`, { brand: brand.name }),
    siteUrl: getSiteUrl(),
    vercelEnv: serverEnv.VERCEL_ENV,
  });
}

// One legal document: the draft banner, the title as the only h1, then the
// sanitized HTML from content/legal (src/lib/legal.ts). Static per locale.
export async function LegalPage({
  params,
  slug,
}: {
  params: Params;
  slug: LegalSlug;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  const doc = await getLegalDoc(locale, slug);
  const titleId = `legal-${slug}-title`;

  return (
    <article aria-labelledby={titleId} className="bg-bg pt-12 pb-20 lg:pt-16">
      <Container>
        <div className="max-w-[68ch]">
          <DraftBanner locale={locale} />
          <h1
            id={titleId}
            className="font-heading mt-10 text-[40px] leading-[1.05] font-extrabold tracking-tight text-balance lg:text-[52px]"
          >
            {doc.title}
          </h1>
        </div>
        <div
          className="legal-prose mt-6"
          // Sanitized at build time by renderLegalMarkdown (allow-listed tags
          // and attributes; links: https, mailto or same-site relative
          // paths); the source is our own markdown in the repository.
          dangerouslySetInnerHTML={{ __html: doc.html }}
        />
      </Container>
    </article>
  );
}
