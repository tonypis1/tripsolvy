import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { createPortal } from "@/server/billing/checkout";
import { getStripeGateway } from "@/server/billing/runtime";
import { getDb } from "@/server/db/client";
import { getAppAccess } from "@/server/invites/gate";
import { logError } from "@/server/log";

const NO_STORE = { "Cache-Control": "no-store" };

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/**
 * POST /api/billing/portal `{ locale }` → `{ url }` of the Stripe Customer Portal for
 * the caller's Annual plan (cancel, invoices, card). 404 `no_subscription` without one.
 */
export async function POST(request: Request) {
  assertAppEnabled();
  let locale: unknown;
  try {
    ({ locale } = (await request.json()) as { locale?: unknown });
  } catch {
    return fail("bad_request", 400);
  }
  if (!hasLocale(routing.locales, locale)) return fail("bad_request", 400);

  try {
    const access = await getAppAccess();
    if (access.kind === "signed-out") return fail("unauthenticated", 401);
    if (access.kind === "closed") return fail("closed", 403);
    if (access.actor.kind !== "user") return fail("account_required", 403);

    const result = await createPortal(access.actor.userId, locale, {
      db: await getDb(),
      stripe: getStripeGateway(),
      siteUrl: new URL(request.url).origin,
    });
    if ("error" in result) return fail(result.error, 404);
    return Response.json(result, { headers: NO_STORE });
  } catch (error) {
    logError("billing", "portal failed", error);
    return fail("server_error", 500);
  }
}
