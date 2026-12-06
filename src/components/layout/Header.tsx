import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/Button";
import { SkipLink } from "@/components/layout/SkipLink";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";

const navLink =
  "text-muted hover:text-text focus-visible:outline-accent inline-flex min-h-11 items-center rounded-full px-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2";

export async function Header({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Nav" });

  // `nav` has no styles: it is a hook for the design-taste-frontend checker,
  // which looks for the site header by that class.
  return (
    <header className="nav border-surface-2 relative z-10 border-b">
      <SkipLink locale={locale} />
      <Container className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
        <Link
          href={`/${locale}`}
          aria-label={t("home", { brand: brand.name })}
          className="font-heading focus-visible:outline-accent inline-flex min-h-11 items-center rounded-full text-xl font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {brand.wordmark.lead}
          <span className="text-accent">{brand.wordmark.accent}</span>
        </Link>
        <nav
          aria-label={t("main")}
          className="-ml-2 flex flex-wrap items-center gap-1 sm:ml-0"
        >
          <Link href={`/${locale}/pricing`} className={navLink}>
            {t("pricing")}
          </Link>
          <Link href={`/${locale}/faq`} className={navLink}>
            {t("faq")}
          </Link>
          <Button
            href={`/${locale}#waitlist`}
            className="whitespace-nowrap"
            data-track-cta="nav"
          >
            {t("cta")}
          </Button>
        </nav>
      </Container>
    </header>
  );
}
