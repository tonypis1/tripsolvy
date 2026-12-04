"use client";

import { Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { routing } from "@/i18n/routing";

// Swaps the leading locale segment and keeps the rest of the path.
function pathForLocale(pathname: string, target: string): string {
  const [, first = "", ...rest] = pathname.split("/");
  const tail = (routing.locales as readonly string[]).includes(first)
    ? rest
    : [first, ...rest];
  return `/${[target, ...tail].filter(Boolean).join("/")}`;
}

export function LanguageSwitcher({ locale }: { locale: string }) {
  const t = useTranslations("Language");
  const pathname = usePathname();

  return (
    <nav aria-label={t("label")} className="flex items-center gap-1">
      <Globe aria-hidden="true" className="text-muted size-4" />
      {routing.locales.map((target) => (
        <Link
          key={target}
          href={pathForLocale(pathname, target)}
          hrefLang={target}
          lang={target}
          aria-current={target === locale ? "true" : undefined}
          className="text-muted hover:text-text aria-[current=true]:bg-surface-2 aria-[current=true]:text-text focus-visible:outline-accent inline-flex min-h-11 items-center rounded-full px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {t(target)}
        </Link>
      ))}
    </nav>
  );
}
