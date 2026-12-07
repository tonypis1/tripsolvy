"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { leaveWaitlist } from "@/app/[locale]/waitlist/actions";
import { Button } from "@/components/ui/Button";
import { track } from "@/lib/analytics";
import { FIELDS, type LeaveState } from "./form-state";
import { WaitlistPageBody, WaitlistPageTitle } from "./WaitlistPage";

const INITIAL: LeaveState = { status: "idle" };

/**
 * Unsubscribe confirmation. Opening the link only shows this; the delete happens
 * when the button posts the form, so mail scanners that fetch links do nothing.
 */
export function UnsubscribeForm({
  token,
  locale,
}: {
  token: string;
  locale: string;
}) {
  const t = useTranslations("Waitlist.unsubscribe");
  const [state, action, pending] = useActionState(leaveWaitlist, INITIAL);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Announce the new state by moving focus to the new heading. A successful
  // removal follows the visitor's explicit form submission; it deliberately
  // has no properties because the URL token and email are sensitive.
  useEffect(() => {
    if (state.status !== "idle") titleRef.current?.focus();
    if (state.status === "unsubscribed") track("waitlist_unsubscribed");
  }, [state]);

  const key = state.status === "idle" ? "prompt" : state.status;
  const done = state.status === "unsubscribed" || state.status === "invalid";

  return (
    <div>
      <WaitlistPageTitle ref={titleRef}>{t(`${key}.title`)}</WaitlistPageTitle>
      <WaitlistPageBody>{t(`${key}.body`)}</WaitlistPageBody>
      {done ? (
        <Button href={`/${locale}`} variant="secondary" className="mt-8">
          {t("home")}
        </Button>
      ) : (
        <form action={action} className="mt-8">
          <input type="hidden" name={FIELDS.token} value={token} />
          <Button
            type="submit"
            disabled={pending}
            className="h-12 px-8 text-base disabled:cursor-wait disabled:opacity-70"
          >
            {pending ? t("pending") : t("button")}
          </Button>
        </form>
      )}
    </div>
  );
}
