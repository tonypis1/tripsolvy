import Link from "next/link";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";

const footerLink =
  "text-muted hover:text-text focus-visible:outline-accent inline-flex min-h-11 items-center rounded-full px-2 text-sm underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2";

export async function Footer({
  locale,
  photoCredits,
}: {
  locale: string;
  // Slot filled by pages that show licensed photos.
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
        <nav aria-label={t("legal")} className="flex flex-wrap gap-x-2">
          <Link href={`/${locale}/privacy`} className={footerLink}>
            {t("privacy")}
          </Link>
          <Link href={`/${locale}/terms`} className={footerLink}>
            {t("terms")}
          </Link>
          <Link href={`/${locale}/cookies`} className={footerLink}>
            {t("cookies")}
          </Link>
          <button
            type="button"
            data-consent-open=""
            className={`${footerLink} cursor-pointer`}
          >
            {t("cookieSettings")}
          </button>
        </nav>
        <p className="text-muted text-sm">
          {t("contact")}:{" "}
          <a
            href={`mailto:${brand.supportEmail}`}
            className="hover:text-text focus-visible:outline-accent rounded underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {brand.supportEmail}
          </a>
        </p>
        {photoCredits ? (
          <div className="text-muted text-xs" data-photo-credits="">
            {photoCredits}
          </div>
        ) : null}
      </Container>
    </footer>
  );
}
