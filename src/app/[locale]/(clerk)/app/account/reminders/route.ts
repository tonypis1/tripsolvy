import { hasLocale } from "next-intl";
import { NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { getActor } from "@/server/auth/actor";
import { turnOffPassReminders } from "@/server/email/notify";
import { getNotifyDeps } from "@/server/email/runtime";
import { logError } from "@/server/log";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * GET /{locale}/app/account/reminders: the opt-out link of the "pass ends soon" email.
 * It acts only for the signed-in user (the proxy sends everyone else to sign-in), so a
 * mail scanner that opens the link changes nothing. Reminders go off, the scheduled
 * email is cancelled, and the account page confirms it.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  assertAppEnabled();
  const { locale: raw } = await params;
  const locale = hasLocale(routing.locales, raw) ? raw : routing.defaultLocale;
  const actor = await getActor();
  if (!actor || actor.kind !== "user") {
    return NextResponse.redirect(new URL(`/${locale}/sign-in`, request.url), {
      headers: NO_STORE,
    });
  }
  const target = new URL(`/${locale}/app/account`, request.url);
  try {
    await turnOffPassReminders(actor.userId, await getNotifyDeps());
    target.searchParams.set("reminders", "off");
  } catch (error) {
    logError("email", "reminder opt-out failed", error);
    target.searchParams.set("reminders", "error");
  }
  return NextResponse.redirect(target, { headers: NO_STORE });
}
