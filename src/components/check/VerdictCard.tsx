import { CircleCheck, OctagonX, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode, Ref } from "react";
import { BetaBadge } from "@/components/app/BetaBadge";
import { hasPriceRef } from "@/config/cities";
import { formatPrice } from "@/lib/format-price";
import { parseFxNote } from "@/lib/fx-note";
import type { CheckResult, Verdict } from "@/server/check/schema";

const LIGHT: Record<
  Verdict,
  { Icon: typeof CircleCheck; tone: string; order: number }
> = {
  green: { Icon: CircleCheck, tone: "text-accent-2", order: 0 },
  yellow: { Icon: TriangleAlert, tone: "text-warning", order: 1 },
  red: { Icon: OctagonX, tone: "text-danger", order: 2 },
};

const euros = (amount: number, locale: "en" | "it") =>
  formatPrice(Math.round(amount * 100), locale);

/**
 * The verdict of one Check. The traffic light is always spelled out in words (the
 * heading) and the lamps differ in shape, never colour alone. The estimate line is
 * always shown. `savingsLink` and `share` are slots for what later tasks add: the link
 * to the explainer of "€ potentially saved" (Task 16) and the Share button (Task 18).
 */
export function VerdictCard({
  result,
  headingRef,
  savingsLink,
  share,
}: {
  result: CheckResult;
  /** Lets the parent move focus to the verdict when it appears. */
  headingRef?: Ref<HTMLHeadingElement>;
  savingsLink?: ReactNode;
  share?: ReactNode;
}) {
  const locale = useLocale() === "it" ? "it" : "en";
  const t = useTranslations("Check.result");
  const cities = useTranslations("Check.cities");
  const city = cities(result.city);
  const { Icon, tone } = LIGHT[result.verdict];
  const fx = parseFxNote(result.fxNote);

  return (
    <section
      aria-label={t("region")}
      className="bg-surface flex flex-col gap-5 rounded-2xl p-5 sm:p-6"
    >
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex shrink-0 gap-1.5">
          {(Object.keys(LIGHT) as Verdict[]).map((verdict) => (
            <span
              key={verdict}
              className={`size-3.5 rounded-full border-2 border-current ${LIGHT[verdict].tone} ${verdict === result.verdict ? "bg-current" : "opacity-40"}`}
            />
          ))}
        </span>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-heading flex items-center gap-2 text-xl font-extrabold focus-visible:outline-none"
        >
          <Icon aria-hidden="true" className={`size-6 shrink-0 ${tone}`} />
          {t(`verdict.${result.verdict}`)}
        </h2>
      </div>

      {result.city === "other" ? (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <BetaBadge label={t("betaOther")} />
        </p>
      ) : null}

      {result.beta ? (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <BetaBadge label={t("betaLabel")} />
          {t("betaNote")}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <h3 className="text-muted text-sm font-semibold">{t("itemsTitle")}</h3>
        {result.items.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {result.items.map((item, index) => (
              <li key={`${item.name}-${index}`} className="flex flex-col">
                <span className="font-semibold">{item.name}</span>
                <span>
                  {t("asked", { amount: euros(item.askedEur, locale) })}
                </span>
                <span className="text-muted text-sm">
                  {!hasPriceRef(result.city)
                    ? t("typicalOther", {
                        min: euros(item.rangeEur[0], locale),
                        max: euros(item.rangeEur[1], locale),
                      })
                    : t("typical", {
                        city,
                        min: euros(item.rangeEur[0], locale),
                        max: euros(item.rangeEur[1], locale),
                      })}
                  {item.fromDataset ? "" : ` (${t("aiEstimate")})`}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t("noItems")}</p>
        )}
        {fx ? (
          <p className="text-muted text-sm">
            {fx.kind === "converted"
              ? t("fxConverted", { currency: fx.currency, date: fx.rateDate })
              : t("fxUnknown", { currency: fx.currency })}
          </p>
        ) : null}
      </div>

      {result.hiddenCosts.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-muted text-sm font-semibold">
            {t("hiddenTitle")}
          </h3>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {result.hiddenCosts.map((cost) => (
              <li key={cost}>{cost}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {result.instead ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-muted text-sm font-semibold">
            {t("insteadTitle")}
          </h3>
          <p>{result.instead}</p>
        </div>
      ) : null}

      {result.scams.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-muted text-sm font-semibold">
            {t("scamsTitle")}
          </h3>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {result.scams.map((scam) => (
              <li key={scam}>{scam}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-sm font-semibold">
        {t("confidence", {
          level: t(`confidenceLevel.${result.confidence}`),
        })}
      </p>

      {result.savedEur > 0 ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
          <span>{t("saved", { amount: euros(result.savedEur, locale) })}</span>
          {savingsLink}
        </p>
      ) : null}

      <p className="text-muted text-sm">{t("estimate")}</p>

      {share}
    </section>
  );
}
