import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { notFound } from "next/navigation";
import { TrackView } from "@/components/analytics/AnalyticsProvider";
import { ProductCards, type Product } from "@/components/app/PaywallPrompt";
import { ManageSubscriptionButton } from "@/components/billing/ManageSubscriptionButton";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { LAUNCH_CITIES, type CityCode } from "@/config/cities";
import { PRICES } from "@/config/pricing";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { loadPassStatus } from "@/server/billing/entitlements";
import { getDb } from "@/server/db/client";
import { getAppAccess } from "@/server/invites/gate";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Pass" });
  return { title: t("metaTitle", { brand: brand.name }) };
}

/** A date in the pass city's own zone (UTC for the Annual), the same on server and browser. */
function formatDate(date: Date, locale: string, city?: CityCode) {
  return new Intl.DateTimeFormat(locale === "it" ? "it-IT" : "en-GB", {
    day: "numeric",
    month: "long",
    hour: city ? "2-digit" : undefined,
    minute: city ? "2-digit" : undefined,
    timeZone: city && city !== "other" ? LAUNCH_CITIES[city].timeZone : "UTC",
  }).format(date);
}

const card = "bg-surface flex flex-col gap-2 rounded-2xl p-5";

// The pass page (Task 17): what the user bought (Trip Pass state, Check credits, the
// Annual) and the products still on offer. Stripe Checkout returns here.
export default async function PassPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    checkout?: string | string[];
    product?: string | string[];
  }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  assertAppEnabled();
  const access = await getAppAccess();
  if (access.kind !== "open") return null;
  const t = await getTranslations({ locale, namespace: "Pass" });
  const cities = await getTranslations({ locale, namespace: "Check.cities" });
  const { checkout, product } = await searchParams;
  const bought =
    checkout === "success" &&
    (product === "trip_pass" ||
      product === "check_pack" ||
      product === "annual")
      ? product
      : null;
  const banner =
    checkout === "success" || checkout === "canceled" ? checkout : null;

  const header = (
    <div className="flex flex-col gap-2">
      <h1 className="font-heading text-3xl font-extrabold tracking-tight">
        {t("title")}
      </h1>
      <p className="text-muted">{t("lead")}</p>
    </div>
  );

  if (access.actor.kind !== "user") {
    return (
      <Container className="py-10">
        <div className="flex max-w-xl flex-col gap-6">
          {header}
          <p>{t("accountRequired")}</p>
          <div>
            <Button href={`/${locale}/sign-up`}>{t("createAccount")}</Button>
          </div>
        </div>
      </Container>
    );
  }

  const status = await loadPassStatus(access.actor.userId, {
    db: await getDb(),
    now: () => new Date(),
  });
  const { Paywall, Pass } = await getMessages({ locale });
  const offer: Product[] =
    status.purchasesLeft === 0
      ? []
      : (["tripPass", "checkPack", "annual"] as const).filter(
          (product) =>
            !(product === "tripPass" && status.tripPass) &&
            !(product === "annual" && status.annual),
        );
  const nothing =
    !status.tripPass && status.checkCredits === 0 && !status.annual;

  return (
    <Container className="py-10">
      <div className="flex max-w-xl flex-col gap-8">
        {header}
        {bought ? (
          <TrackView
            event="purchase_completed"
            props={{ product: bought, test: true }}
          />
        ) : null}
        {status.tripPassEnded ? <TrackView event="pass_expired" /> : null}
        {banner ? (
          <p
            role="status"
            className="bg-surface-2 rounded-2xl p-4 font-semibold"
          >
            {t(`banner.${banner}`)}
          </p>
        ) : null}

        <section aria-labelledby="pass-yours" className="flex flex-col gap-4">
          <h2 id="pass-yours" className="font-heading text-2xl font-extrabold">
            {t("yours")}
          </h2>
          {nothing ? <p className="text-muted">{t("nothing")}</p> : null}
          {status.tripPass ? (
            <div className={card} data-testid="pass-trip">
              <h3 className="font-heading text-lg font-extrabold">
                {t("tripPass.title")}
              </h3>
              {status.tripPass.state === "unused" ? (
                <>
                  <p className="font-semibold">{t("tripPass.unused")}</p>
                  <p className="text-muted">
                    {t("tripPass.unusedDetail", {
                      hours: PRICES.tripPass.hours,
                    })}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold">
                    {t("tripPass.active", {
                      city: cities(status.tripPass.city),
                    })}
                  </p>
                  <p>
                    {t("tripPass.until", {
                      date: formatDate(
                        status.tripPass.expiresAt,
                        locale,
                        status.tripPass.city,
                      ),
                    })}
                  </p>
                  <p className="text-muted">
                    {t("tripPass.requests", {
                      used: status.tripPass.requestsUsed,
                      max: status.tripPass.requestsMax,
                    })}
                  </p>
                </>
              )}
            </div>
          ) : null}
          {status.checkCredits > 0 ? (
            <div className={card} data-testid="pass-check">
              <h3 className="font-heading text-lg font-extrabold">
                {t("checkPack.title")}
              </h3>
              <p className="font-semibold">
                {t("checkPack.credits", { count: status.checkCredits })}
              </p>
            </div>
          ) : null}
          {status.annual ? (
            <div className={card} data-testid="pass-annual">
              <h3 className="font-heading text-lg font-extrabold">
                {t("annual.title")}
              </h3>
              <p className="font-semibold">
                {status.annual.expiresAt
                  ? t("annual.until", {
                      date: formatDate(status.annual.expiresAt, locale),
                    })
                  : t("annual.noEnd")}
              </p>
              <p className="text-muted">
                {t("annual.requests", {
                  used: status.annual.requestsUsed,
                  max: status.annual.requestsMax,
                })}
              </p>
              <NextIntlClientProvider messages={{ Pass }}>
                <ManageSubscriptionButton />
              </NextIntlClientProvider>
            </div>
          ) : null}
        </section>

        <section aria-labelledby="pass-buy" className="flex flex-col gap-4">
          <h2 id="pass-buy" className="font-heading text-2xl font-extrabold">
            {t("buyTitle")}
          </h2>
          <p className="text-muted">
            {t("purchasesLeft", { count: status.purchasesLeft })}
          </p>
          {offer.length > 0 ? (
            <NextIntlClientProvider messages={{ Paywall }}>
              <ProductCards products={offer} />
            </NextIntlClientProvider>
          ) : null}
        </section>
      </div>
    </Container>
  );
}
