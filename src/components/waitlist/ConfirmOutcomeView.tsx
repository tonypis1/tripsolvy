import { CircleCheck } from "lucide-react";
import { TrackView } from "@/components/analytics/AnalyticsProvider";
import { Button } from "@/components/ui/Button";
import type { ConfirmResult } from "@/server/waitlist/types";
import { WaitlistForm } from "./WaitlistForm";
import { WaitlistPageBody, WaitlistPageTitle } from "./WaitlistPage";

export type ConfirmOutcome = ConfirmResult | "error";

/**
 * What the confirm page shows for each outcome. Translations come in as `t`
 * (namespace `Waitlist.confirm`), so the view stays synchronous and testable.
 */
export function ConfirmOutcomeView({
  outcome,
  locale,
  t,
}: {
  outcome: ConfirmOutcome;
  locale: string;
  t: (key: string) => string;
}) {
  if (outcome === "confirmed") {
    return (
      <>
        <TrackView event="waitlist_confirmed" />
        <CircleCheck
          aria-hidden="true"
          className="text-accent-2 mb-6 size-14"
          strokeWidth={2.25}
        />
        <WaitlistPageTitle>{t("confirmed.title")}</WaitlistPageTitle>
        <WaitlistPageBody>{t("confirmed.body")}</WaitlistPageBody>
        <ol className="mt-6 flex flex-col gap-3 text-lg">
          {(["next1", "next2", "next3"] as const).map((key, i) => (
            <li key={key}>
              <span className="text-accent font-heading font-extrabold">
                {i + 1}.
              </span>{" "}
              {t(`confirmed.${key}`)}
            </li>
          ))}
        </ol>
      </>
    );
  }

  return (
    <>
      <WaitlistPageTitle>{t(`${outcome}.title`)}</WaitlistPageTitle>
      <WaitlistPageBody>{t(`${outcome}.body`)}</WaitlistPageBody>
      {outcome === "expired" ? (
        // Expired: the normal sign-up form again (no scriptable resend button).
        <div className="mt-10">
          <WaitlistForm locale={locale} />
        </div>
      ) : (
        outcome !== "already_confirmed" && (
          <Button href={`/${locale}#waitlist`} className="mt-8">
            {t("home")}
          </Button>
        )
      )}
    </>
  );
}
