"use client";

import { Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, type MouseEvent } from "react";
import { clerkRoutesOpened } from "@/components/auth/ClerkMarker";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { track } from "@/lib/analytics";
import { useHydrated } from "@/lib/use-hydrated";

const linkClass =
  "text-muted hover:text-text aria-[current=page]:bg-surface-2 aria-[current=page]:text-text focus-visible:outline-accent inline-flex min-h-11 items-center rounded-full px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2";

// A client navigation keeps the other language's tree mounted but hidden, and with it a
// second Clerk provider that hangs the sign-up steps (see src/app/[locale]/(clerk)/layout.tsx).
// So once Clerk has been opened in this tab, switching language reloads the page.
function reloadIfClerkOpened(event: MouseEvent<HTMLAnchorElement>) {
  const opensElsewhere =
    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
  if (!clerkRoutesOpened() || opensElsewhere) return;
  event.preventDefault();
  window.location.assign(event.currentTarget.href);
}

function Links({
  locale,
  query,
  ready = false,
}: {
  locale: string;
  query: string;
  // True for the copy that reads the query (not the Suspense fallback). Once
  // that copy is also hydrated, links carry data-ready="" so tests can wait
  // for hydration before clicking.
  ready?: boolean;
}) {
  const t = useTranslations("Language");
  const pathname = usePathname();
  const hydrated = useHydrated();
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
      data-ready={ready && hydrated ? "" : undefined}
      onClick={
        target === locale
          ? undefined
          : (event) => {
              track("locale_switched", { to: target });
              reloadIfClerkOpened(event);
            }
      }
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
  return <Links locale={locale} query={query} ready />;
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
