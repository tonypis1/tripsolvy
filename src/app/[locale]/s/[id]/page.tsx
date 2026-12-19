import { CircleCheck, OctagonX, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { hasPriceRef } from "@/config/cities";
import { routing } from "@/i18n/routing";
import { formatPrice } from "@/lib/format-price";
import { assertAppEnabled } from "@/server/app-enabled";
import { getDb } from "@/server/db/client";
import { loadShare } from "@/server/share/service";

// A blocking route (as global-not-found.tsx): the whole verdict is in the first HTML
// response, so it works without JavaScript. A deleted share shows a localized "no
// longer shared" screen (noindex). Its HTTP status is 200: with cacheComponents a
// page-level notFound() cannot set 404 either (see global-not-found.tsx) and would only
// show Next's bare English 404.
export const instant = false;

type Params = Promise<{ locale: string; id: string }>;

const LIGHT = {
  green: { Icon: CircleCheck, tone: "text-accent-2" },
  yellow: { Icon: TriangleAlert, tone: "text-warning" },
  red: { Icon: OctagonX, tone: "text-danger" },
} as const;

async function load(id: string) {
  await connection();
  return loadShare(id, { db: await getDb() });
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { locale, id } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const robots = { index: false, follow: false };
  const shared = await load(id);
  const t = await getTranslations({ locale, namespace: "Share" });
  if (!shared) return { title: t("gone.title"), robots };
  const result = await getTranslations({ locale, namespace: "Check.result" });
  const title = t("metaTitle", {
    brand: brand.name,
    verdict: result(`verdict.${shared.verdict}`),
  });
  return { title, robots, openGraph: { title }, twitter: { title } };
}

// A shared Check verdict (Task 18): public, noindex, server-rendered so it works
// without JavaScript. Only the copied public payload is shown (no photo, no prices
// paid). A deleted share, or one whose request was deleted, shows the "gone" screen.
export default async function SharedVerdictPage({
  params,
}: {
  params: Params;
}) {
  const { locale, id } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  assertAppEnabled();
  const shared = await load(id);
  const t = await getTranslations({ locale, namespace: "Share" });
  if (!shared) {
    return (
      <Container className="py-10">
        <div className="flex max-w-xl flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="font-heading text-3xl font-extrabold tracking-tight">
              {t("gone.title")}
            </h1>
            <p className="text-muted">{t("gone.lead")}</p>
          </div>
          <div>
            <Button href={`/${locale}`}>
              {t("cta", { brand: brand.name })}
            </Button>
          </div>
        </div>
      </Container>
    );
  }

  const r = await getTranslations({ locale, namespace: "Check.result" });
  const cities = await getTranslations({ locale, namespace: "Check.cities" });
  const city = cities(shared.city);
  const euros = (amount: number) =>
    formatPrice(Math.round(amount * 100), locale);
  const { Icon, tone } = LIGHT[shared.verdict];

  return (
    <Container className="py-10">
      <article className="flex max-w-xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl font-extrabold tracking-tight">
            {t("title", { brand: brand.name })}
          </h1>
          <p className="text-muted">
            {shared.city === "other" ? t("leadOther") : t("lead", { city })}
          </p>
        </div>

        <section
          aria-labelledby="shared-verdict"
          className="bg-surface flex flex-col gap-5 rounded-2xl p-5 sm:p-6"
        >
          <h2
            id="shared-verdict"
            className="font-heading flex items-center gap-2 text-xl font-extrabold"
          >
            <Icon aria-hidden="true" className={`size-6 shrink-0 ${tone}`} />
            {r(`verdict.${shared.verdict}`)}
          </h2>

          {shared.items.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-muted text-sm font-semibold">
                {r("itemsTitle")}
              </h3>
              <ul className="flex flex-col gap-3">
                {shared.items.map((item, index) => (
                  <li key={`${item.name}-${index}`} className="flex flex-col">
                    <span className="font-semibold">{item.name}</span>
                    <span className="text-muted text-sm">
                      {!hasPriceRef(shared.city)
                        ? r("typicalOther", {
                            min: euros(item.rangeEur[0]),
                            max: euros(item.rangeEur[1]),
                          })
                        : r("typical", {
                            city,
                            min: euros(item.rangeEur[0]),
                            max: euros(item.rangeEur[1]),
                          })}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {shared.hiddenCosts.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-muted text-sm font-semibold">
                {r("hiddenTitle")}
              </h3>
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {shared.hiddenCosts.map((cost) => (
                  <li key={cost}>{cost}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {shared.instead ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-muted text-sm font-semibold">
                {r("insteadTitle")}
              </h3>
              <p>{shared.instead}</p>
            </div>
          ) : null}

          {shared.scams.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-muted text-sm font-semibold">
                {r("scamsTitle")}
              </h3>
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {shared.scams.map((scam) => (
                  <li key={scam}>{scam}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className="text-sm font-semibold">
            {r("confidence", {
              level: r(`confidenceLevel.${shared.confidence}`),
            })}
          </p>
          <p className="text-muted text-sm">
            {r("estimate")} {t("disclaimer")}
          </p>
        </section>

        <div>
          <Button href={`/${locale}`}>{t("cta", { brand: brand.name })}</Button>
        </div>
      </article>
    </Container>
  );
}
