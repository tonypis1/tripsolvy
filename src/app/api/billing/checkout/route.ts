import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { createCheckout } from "@/server/billing/checkout";
import { PRODUCT_KEYS, type ProductKey } from "@/server/billing/products";
import { getStripeGateway } from "@/server/billing/runtime";
import { getDb } from "@/server/db/client";
import { getAppAccess } from "@/server/invites/gate";
import { logError } from "@/server/log";

const NO_STORE = { "Cache-Control": "no-store" };

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: NO_STORE });
}

const isProduct = (value: unknown): value is ProductKey =>
  typeof value === "string" &&
  (PRODUCT_KEYS as readonly string[]).includes(value);

/**
 * POST /api/billing/checkout `{ product, locale }` → `{ url }` of a Stripe Checkout
 * Session (test mode). Signed-in beta users only: signed out → 401, closed → 403, an
 * anonymous invite session → 403 `account_required`. 409 `limit_reached` (3 test
 * purchases) or `pass_active` (a Trip Pass is unused, active or being paid).
 */
export async function POST(request: Request) {
  assertAppEnabled();
  let body: { product?: unknown; locale?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail("bad_request", 400);
  }
  const { product, locale } = body;
  if (!isProduct(product) || !hasLocale(routing.locales, locale)) {
    return fail("bad_request", 400);
  }

  try {
    const access = await getAppAccess();
    if (access.kind === "signed-out") return fail("unauthenticated", 401);
    if (access.kind === "closed") return fail("closed", 403);
    if (access.actor.kind !== "user") return fail("account_required", 403);

    const t = await getTranslations({ locale, namespace: "Paywall.checkout" });
    // The deployment's own origin, so a preview returns to the preview.
    const origin = new URL(request.url).origin;
    const result = await createCheckout(access.actor.userId, product, locale, {
      db: await getDb(),
      stripe: getStripeGateway(),
      now: () => new Date(),
      siteUrl: origin,
      copy: {
        waiver: t("waiver", { termsUrl: `${origin}/${locale}/terms` }),
        submit: t("submit"),
      },
    });
    if ("error" in result) return fail(result.error, 409);
    return Response.json(result, { headers: NO_STORE });
  } catch (error) {
    logError("billing", "checkout failed", error);
    return fail("server_error", 500);
  }
}
