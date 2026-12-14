import { hasLocale } from "next-intl";
import { CITY_CODES, type CityCode } from "@/config/cities";
import { routing, type Locale } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { TEST_AI_SCRIPT_HEADER } from "@/server/check/ai-scripts";
import { MAX_IMAGE_BYTES } from "@/server/check/image";
import {
  allowAiRequest,
  getCheckDeps,
  photoOptInEnabled,
} from "@/server/check/runtime";
import type { CheckError } from "@/server/check/schema";
import { runCheck } from "@/server/check/service";
import { syncPassReminders } from "@/server/email/notify";
import { afterEmail } from "@/server/email/runtime";
import { getAppAccess } from "@/server/invites/gate";
import { clientIpFrom } from "@/server/ip-hash";
import { logError } from "@/server/log";
import { recordRefusal } from "@/server/quota/reserve";
import { getQuotaDeps } from "@/server/quota/runtime";

/**
 * Vercel Hobby allows at most 300 s per function (fluid compute, the default):
 * https://vercel.com/docs/functions/configuring-functions/duration (checked 2026-12-08).
 * The AI call can take 60 s per attempt, retried once by the SDK and once more by
 * runStructured after an invalid output (~240 s worst case), so the call gets its own
 * deadline below the function limit and is aborted (and refunded) before it.
 */
export const maxDuration = 300;
const AI_DEADLINE_MS = 270_000;

/** Whole multipart body (photo + small fields). Vercel itself refuses > 4.5 MB. */
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const MAX_CONTEXT_CHARS = 140;

type RouteError =
  | CheckError
  | "unauthenticated"
  | "closed"
  | "bad_request"
  | "too_large"
  | "server_error";

const STATUS: Record<RouteError, number> = {
  unauthenticated: 401,
  closed: 403,
  bad_request: 400,
  too_large: 413,
  bad_image: 415,
  unsupported: 422,
  unreadable: 422,
  no_credit: 402,
  pass_other_city: 402,
  fair_use: 402,
  rate_limited: 429,
  budget_free_paused: 503,
  budget_all_paused: 503,
  ai_failed: 502,
  server_error: 500,
};

const NO_STORE = { "Cache-Control": "no-store" };

function fail(error: RouteError, extra: Record<string, unknown> = {}) {
  return Response.json(
    { error, ...extra },
    { status: STATUS[error], headers: NO_STORE },
  );
}

const isCity = (value: unknown): value is CityCode =>
  typeof value === "string" &&
  (CITY_CODES as readonly string[]).includes(value);

type ParsedForm = {
  image: Uint8Array;
  city: CityCode;
  context?: string;
  savePhoto: boolean;
  locale?: Locale;
};

async function parseForm(
  request: Request,
): Promise<ParsedForm | "bad_request" | "too_large"> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return "too_large";
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return "bad_request";
  }
  const image = form.get("image");
  const city = form.get("city");
  const context = form.get("context");
  const locale = form.get("locale");
  if (!(image instanceof Blob) || !isCity(city)) return "bad_request";
  if (image.size > MAX_IMAGE_BYTES) return "too_large";
  if (context !== null && typeof context !== "string") return "bad_request";
  if (context && [...context].length > MAX_CONTEXT_CHARS) return "bad_request";
  return {
    image: new Uint8Array(await image.arrayBuffer()),
    city,
    context: context || undefined,
    savePhoto: form.get("savePhoto") === "true",
    locale:
      typeof locale === "string" && hasLocale(routing.locales, locale)
        ? locale
        : undefined,
  };
}

/**
 * POST /api/check (multipart: `image`, `city`, optional `context` ≤ 140 chars,
 * `savePhoto` = "true", `locale`). Order: app switch → beta gate → input → rate limit →
 * runCheck (image sniff → model price → budget level + reserve → AI → caps → settle).
 * The gate is the pages' one (getAppAccess): signed out → 401; a user without a live
 * invite (never redeemed, or revoked) → 403 `closed`, before any quota row or AI call.
 * The input is read before the rate limit because a refusal row needs its city.
 * Answers `{ result: CheckResult }` or `{ error, passCity? }` with a status per code.
 */
export async function POST(request: Request) {
  assertAppEnabled();
  // Everything after the switch answers JSON, never Next's HTML error page.
  try {
    const access = await getAppAccess();
    if (access.kind === "signed-out") return fail("unauthenticated");
    if (access.kind === "closed") return fail("closed");
    const { actor } = access;

    const form = await parseForm(request);
    if (typeof form === "string") return fail(form);

    if (!(await allowAiRequest(actor, clientIpFrom(request.headers)))) {
      try {
        await recordRefusal(
          actor,
          "check",
          form.city,
          "rate_limited",
          await getQuotaDeps(),
        );
      } catch (error) {
        // The refusal row is bookkeeping: the caller still gets the 429.
        logError("check", "refusal row failed", error);
      }
      return fail("rate_limited");
    }

    const deps = await getCheckDeps({
      scriptHeader: request.headers.get(TEST_AI_SCRIPT_HEADER),
      signal: AbortSignal.any([
        request.signal,
        AbortSignal.timeout(AI_DEADLINE_MS),
      ]),
    });
    const outcome = await runCheck(
      {
        actor,
        city: form.city,
        image: form.image,
        context: form.context,
        savePhoto: form.savePhoto && photoOptInEnabled(),
        locale:
          form.locale ??
          (actor.kind === "user" ? actor.locale : routing.defaultLocale),
      },
      deps,
    );
    // A Trip Pass may have been activated (or made fresh again by a refund): keep its
    // "ends in 6 hours" email in step, after the response (Task 20).
    if (actor.kind === "user") {
      const { userId } = actor;
      afterEmail("pass reminder", (deps) => syncPassReminders(userId, deps));
    }
    if (!outcome.ok) {
      return fail(
        outcome.error,
        outcome.passCity ? { passCity: outcome.passCity } : {},
      );
    }
    return Response.json({ result: outcome.result }, { headers: NO_STORE });
  } catch (error) {
    logError("check", "request failed", error);
    return fail("server_error");
  }
}
