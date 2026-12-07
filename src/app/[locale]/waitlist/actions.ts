"use server";

import { SeverityNumber } from "@opentelemetry/api-logs";
import { headers } from "next/headers";
import {
  FIELDS,
  type JoinState,
  type JoinValues,
  type LeaveState,
} from "@/components/waitlist/form-state";
import { clientIpFrom } from "@/server/ip-hash";
import { logError } from "@/server/log";
import { emitPostHogLog } from "@/server/posthog-log";
import { parseEmail } from "@/server/waitlist/normalize";
import { getWaitlistDeps, hashClientIp } from "@/server/waitlist/runtime";
import { subscribe, unsubscribe } from "@/server/waitlist/service";

const text = (formData: FormData, name: string, max = 320) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.slice(0, max) : "";
};

/**
 * Waitlist sign-up (progressive enhancement: works as a plain form POST too).
 * New, pending and already-confirmed addresses get the same success answer; the
 * email itself is sent after the response (see deferMailer).
 */
export async function joinWaitlist(
  _previous: JoinState,
  formData: FormData,
): Promise<JoinState> {
  // Bots fill the hidden field: pretend success, store and send nothing.
  if (text(formData, FIELDS.honeypot).trim()) return { status: "success" };

  const locale = text(formData, FIELDS.locale) === "it" ? "it" : "en";
  const values: JoinValues = {
    email: text(formData, FIELDS.email),
    nextCity: text(formData, FIELDS.nextCity, 32),
    travelParty: text(formData, FIELDS.travelParty, 32),
    consent: formData.get(FIELDS.consent) === "yes",
  };
  const { consent } = values;

  const errors: NonNullable<Extract<JoinState, { status: "error" }>["errors"]> =
    {};
  if (!parseEmail(values.email)) errors.email = "invalid";
  if (!consent) errors.consent = "required";
  if (errors.email || errors.consent)
    return { status: "error", errors, values };

  try {
    const ip = clientIpFrom(await headers());
    const result = await subscribe(
      {
        email: values.email,
        locale,
        nextCity: values.nextCity || undefined,
        travelParty: values.travelParty || undefined,
        consent,
        ipHash: ip ? hashClientIp(ip) : undefined,
      },
      await getWaitlistDeps(),
    );
    if (result.ok) {
      await emitPostHogLog(
        "waitlist_subscription_processed",
        SeverityNumber.INFO,
        { outcome: "accepted" },
      );
      return { status: "success" };
    }
    if (result.error === "rate_limited") {
      await emitPostHogLog(
        "waitlist_subscription_processed",
        SeverityNumber.WARN,
        { outcome: "rate_limited" },
      );
      return { status: "error", formError: "rate_limited", values };
    }
    return {
      status: "error",
      errors:
        result.error === "invalid_email"
          ? { email: "invalid" }
          : { consent: "required" },
      values,
    };
  } catch (error) {
    logError("waitlist", "subscribe failed", error);
    return { status: "error", formError: "server", values };
  }
}

/** Unsubscribe button on the unsubscribe page (a GET alone never deletes). */
export async function leaveWaitlist(
  _previous: LeaveState,
  formData: FormData,
): Promise<LeaveState> {
  try {
    const result = await unsubscribe(
      text(formData, FIELDS.token, 128),
      await getWaitlistDeps(),
    );
    await emitPostHogLog(
      "waitlist_unsubscribe_processed",
      SeverityNumber.INFO,
      { outcome: result },
    );
    return { status: result };
  } catch (error) {
    logError("waitlist", "unsubscribe failed", error);
    return { status: "error" };
  }
}
