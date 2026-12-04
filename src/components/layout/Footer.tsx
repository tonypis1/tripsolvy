import Link from "next/link";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { FOOTER_LEGAL_LINKS } from "@/config/footer";

const footerLink =
  "text-muted hover:text-text focus-visible:outline-accent inline-flex min-h-11 items-center rounded-full px-2 text-sm underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2";

export async function Footer({
  locale,
  photoCredits,
}: {
  locale: string;
  // Slot filled by pages that show licensed photos. The slot content renders
  // its own wrapper, so pages without credits leave no empty element.
  photoCredits?: ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "Footer" });

  return (
    <footer className="border-surface-2 mt-auto border-t">
      <Container className="flex flex-col gap-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <LanguageSwitcher locale={locale} />
          <ThemeToggle />
        </div>
        {/* Driven by FOOTER_LEGAL_LINKS, empty until the legal pages and the
            consent banner ship (Tasks 12/13). */}
        {FOOTER_LEGAL_LINKS.length > 0 ? (
          <nav aria-label={t("legal")} className="flex flex-wrap gap-x-2">
            {FOOTER_LEGAL_LINKS.map((entry) =>
              entry.kind === "link" ? (
                <Link
                  key={entry.label}
                  href={`/${locale}${entry.path}`}
                  className={footerLink}
                >
                  {t(entry.label)}
                </Link>
              ) : (
                <button
                  key={entry.label}
                  type="button"
                  data-consent-open=""
                  className={`${footerLink} cursor-pointer`}
                >
                  {t(entry.label)}
                </button>
              ),
            )}
          </nav>
        ) : null}
        <p className="text-muted text-sm">
          {t("contact")}{" "}
          <a
            href={`mailto:${brand.supportEmail}`}
            className="hover:text-text focus-visible:outline-accent rounded underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {brand.supportEmail}
          </a>
        </p>
        {photoCredits}
      </Container>
    </footer>
  );
}
