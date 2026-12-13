import { Camera, Compass, ExternalLink, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { LAUNCH_CITIES, type CityCode } from "@/config/cities";
import { formatPrice } from "@/lib/format-price";
import type { Confidence, Verdict } from "@/server/check/schema";

/** A history item as sent to the client (dates as ISO strings). */
export type HistoryItemView =
  | {
      id: string;
      kind: "now";
      createdAt: string;
      city: CityCode;
      name: string | null;
      reason: string | null;
      went: boolean;
    }
  | {
      id: string;
      kind: "check";
      createdAt: string;
      city: CityCode;
      verdict: Verdict | null;
      confidence: Confidence | null;
      savedEur: number;
    };

export type TripGroupView = {
  key: string;
  city: CityCode;
  items: HistoryItemView[];
};

const zoneOf = (city: CityCode) =>
  city === "other" ? "UTC" : LAUNCH_CITIES[city].timeZone;

/** Dates in the trip city's own zone, so server and browser render the same text. */
function formatDate(iso: string, city: CityCode, locale: "en" | "it") {
  return new Intl.DateTimeFormat(locale === "it" ? "it-IT" : "en-GB", {
    day: "numeric",
    month: "long",
    timeZone: zoneOf(city),
  }).format(new Date(iso));
}

function formatTime(iso: string, city: CityCode, locale: "en" | "it") {
  return new Intl.DateTimeFormat(locale === "it" ? "it-IT" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: zoneOf(city),
  }).format(new Date(iso));
}

/** Plain maps search link (name + city): no API call, no key, no coordinates stored. */
function mapsSearchUrl(name: string, cityName: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${cityName}`)}`;
}

/** One trip (a city and its requests, newest first) with a delete button per item. */
export function TripGroup({
  group,
  pending,
  onDelete,
}: {
  group: TripGroupView;
  pending: string | null;
  onDelete: (id: string) => void;
}) {
  const locale = useLocale() === "it" ? "it" : "en";
  const t = useTranslations("History");
  const cities = useTranslations("Check.cities");
  const verdicts = useTranslations("Check.result");
  const cityName = cities(group.city);
  const oldest = group.items[group.items.length - 1]!;
  const headingId = `trip-${group.key}`;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="font-heading text-xl font-extrabold">
        {t("trip", {
          city: cityName,
          date: formatDate(oldest.createdAt, group.city, locale),
        })}
      </h2>
      <ul className="flex flex-col gap-3">
        {group.items.map((item) => {
          const date = `${formatDate(item.createdAt, item.city, locale)} ${formatTime(item.createdAt, item.city, locale)}`;
          const kindLabel = item.kind === "now" ? t("now") : t("check");
          return (
            <li
              key={item.id}
              data-testid="history-item"
              data-request-id={item.id}
              className="bg-surface flex flex-col gap-2 rounded-2xl p-4"
            >
              <div className="flex items-start gap-3">
                {item.kind === "now" ? (
                  <Compass
                    aria-hidden="true"
                    className="text-accent mt-0.5 size-5 shrink-0"
                  />
                ) : (
                  <Camera
                    aria-hidden="true"
                    className="text-accent-2 mt-0.5 size-5 shrink-0"
                  />
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="text-muted text-sm">
                    <span className="font-semibold">{kindLabel}</span> ·{" "}
                    <time dateTime={item.createdAt}>{date}</time>
                  </p>
                  {item.kind === "now" ? (
                    <>
                      <p className="font-semibold break-words">
                        {item.name ?? t("noName")}
                      </p>
                      {item.reason ? <p>{item.reason}</p> : null}
                      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                        {item.went ? (
                          <span className="font-semibold">{t("went")}</span>
                        ) : null}
                        {item.name ? (
                          <a
                            href={mapsSearchUrl(item.name, cityName)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="focus-visible:outline-accent inline-flex items-center gap-1 underline underline-offset-4 focus-visible:outline-2"
                          >
                            {t("openMap")}
                            <ExternalLink
                              aria-hidden="true"
                              className="size-3.5"
                            />
                          </a>
                        ) : null}
                      </p>
                    </>
                  ) : (
                    <>
                      {item.verdict ? (
                        <p className="font-semibold">
                          {verdicts(`verdict.${item.verdict}`)}
                        </p>
                      ) : null}
                      {item.savedEur > 0 ? (
                        <p>
                          {verdicts("saved", {
                            amount: formatPrice(
                              Math.round(item.savedEur * 100),
                              locale,
                            ),
                          })}
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  disabled={pending !== null}
                  className="text-muted hover:text-text focus-visible:outline-accent inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 disabled:opacity-60"
                >
                  <Trash2 aria-hidden="true" className="size-5" />
                  <span className="sr-only">
                    {t("deleteItem", { kind: kindLabel, date })}
                  </span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
