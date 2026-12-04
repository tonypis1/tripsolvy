import { getTranslations } from "next-intl/server";

export const MAIN_ID = "main-content";

export async function SkipLink({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Nav" });
  return (
    <a
      href={`#${MAIN_ID}`}
      className="bg-accent text-on-accent focus-visible:outline-text sr-only z-50 rounded-full px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      {t("skip")}
    </a>
  );
}
