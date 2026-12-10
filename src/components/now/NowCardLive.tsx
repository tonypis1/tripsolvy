import {
  Clock,
  Footprints,
  Lightbulb,
  Navigation,
  Sparkles,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode, Ref } from "react";
import type { NowOption } from "@/server/now/schema";

const goLink =
  "bg-accent text-on-accent focus-visible:outline-accent inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition-[filter] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * "Go": the maps directions link, opened in a new tab. `onGo` records the choice (the
 * caller sends it once per request), on a click (Ctrl/Cmd-click included) or a middle
 * click; a long-press "open in new tab" on mobile is not seen. The link always opens.
 */
export function GoLink({
  option,
  onGo,
  className = "",
}: {
  option: NowOption;
  onGo?: (option: NowOption) => void;
  className?: string;
}) {
  const t = useTranslations("Now.card");
  return (
    <a
      href={option.mapsUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t("goLabel", { name: option.name })}
      onClick={() => onGo?.(option)}
      // Middle click opens a new tab without a click event.
      onAuxClick={(event) => {
        if (event.button === 1) onGo?.(option);
      }}
      className={`${goLink} ${className}`}
    >
      {t("go")}
      <Navigation aria-hidden="true" className="size-4" />
    </a>
  );
}

/** Walking minutes and the closing time ("open until", or none listed). */
export function OptionFacts({
  option,
  small = false,
}: {
  option: NowOption;
  small?: boolean;
}) {
  const t = useTranslations("Now.card");
  return (
    <ul
      className={`flex flex-wrap gap-x-4 gap-y-1 font-medium ${small ? "text-xs" : "text-sm"}`}
    >
      <li className="flex items-center gap-1.5">
        <Footprints aria-hidden="true" className="text-accent size-4" />
        {t("walk", { minutes: option.walkMinutes })}
      </li>
      <li className="flex items-center gap-1.5">
        <Clock aria-hidden="true" className="text-accent size-4" />
        {option.openUntil
          ? t("openUntil", { time: option.openUntil })
          : t("noClose")}
      </li>
    </ul>
  );
}

/**
 * One live Now proposal in the Notturno card look of the landing's `NowCard` (straight
 * card, aqua offset shadow), without its "Example" tag: these are real places. The
 * place name is the heading the flow focuses when the card appears. `actions` is the
 * slot next to Go (the Spin button).
 */
export function NowCardLive({
  option,
  headingRef,
  onGo,
  actions,
}: {
  option: NowOption;
  headingRef?: Ref<HTMLHeadingElement>;
  onGo?: (option: NowOption) => void;
  actions?: ReactNode;
}) {
  const t = useTranslations("Now.card");
  return (
    <article className="bg-surface text-text flex flex-col gap-3 rounded-[20px] p-5 shadow-[6px_6px_0_0_var(--accent-2)] sm:p-6">
      <p className="text-accent-2 flex items-center gap-1.5 text-xs font-semibold">
        <Sparkles aria-hidden="true" className="size-3.5" />
        {t("label")}
      </p>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="font-heading text-2xl font-extrabold break-words focus-visible:outline-none lg:text-[28px]"
      >
        {option.name}
      </h2>
      {option.reason ? <p className="text-muted">{option.reason}</p> : null}
      <OptionFacts option={option} />
      {option.tip ? (
        <p className="bg-surface-2 flex items-start gap-2 rounded-xl p-3 text-sm">
          <Lightbulb
            aria-hidden="true"
            className="text-accent mt-0.5 size-4 shrink-0"
          />
          <span>
            <span className="font-semibold">{t("tip")}:</span> {option.tip}
          </span>
        </p>
      ) : null}
      <div className="mt-1 flex flex-wrap gap-3">
        <GoLink option={option} onGo={onGo} className="flex-1" />
        {actions}
      </div>
    </article>
  );
}
