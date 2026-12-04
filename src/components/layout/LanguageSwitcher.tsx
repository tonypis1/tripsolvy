"use client";

import { Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

const linkClass =
  "text-muted hover:text-text aria-[current=page]:bg-surface-2 aria-[current=page]:text-text focus-visible:outline-accent inline-flex min-h-11 items-center rounded-full px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2";

function Links({ locale, query }: { locale: string; query: string }) {
  const t = useTranslations("Language");
  const pathname = usePathname();
  // next-intl's Link adds the locale prefix; the query string (e.g. a
  // confirmation ?token=) is appended here. The hash is not kept.
  const href = query ? `${pathname}?${query}` : pathname;

  return routing.locales.map((target) => (
    <Link
      key={target}
      href={href}
      locale={target}
      lang={target}
      hrefLang={target}
      aria-current={target === locale ? "page" : undefined}
      className={linkClass}
    >
      {t(target)}
    </Link>
  ));
}

// useSearchParams needs a Suspense boundary under cacheComponents. The
// fallback (what the server renders) has the same links without the query, so
// the server HTML is never wrong.
function WithQuery({ locale }: { locale: string }) {
  const query = useSearchParams().toString();
  return <Links locale={locale} query={query} />;
}

export function LanguageSwitcher({ locale }: { locale: string }) {
  const t = useTranslations("Language");

  return (
    <nav aria-label={t("label")} className="flex items-center gap-1">
      <Globe aria-hidden="true" className="text-muted size-4" />
      <Suspense fallback={<Links locale={locale} query="" />}>
        <WithQuery locale={locale} />
      </Suspense>
    </nav>
  );
}
