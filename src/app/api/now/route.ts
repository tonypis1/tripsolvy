import { hasLocale } from "next-intl";
import { z } from "zod";
import { routing } from "@/i18n/routing";
import { NowPlace } from "@/lib/now-defaults";
import { assertAppEnabled } from "@/server/app-enabled";
import { TEST_AI_SCRIPT_HEADER } from "@/server/check/ai-scripts";
import { allowAiRequest } from "@/server/check/runtime";
import { getDb } from "@/server/db/client";
import { syncPassReminders } from "@/server/email/notify";
import { afterEmail } from "@/server/email/runtime";
import { getAppAccess } from "@/server/invites/gate";
import { clientIpFrom } from "@/server/ip-hash";
import { logError } from "@/server/log";
import { getNowDeps } from "@/server/now/runtime";
import { NowInput, type NowError } from "@/server/now/schema";
import { runNow } from "@/server/now/service";
import { saveNowDefaults } from "@/server/trips/now-defaults";

/**
 * Vercel Hobby allows at most 300 s per function (fluid compute, the default):
 * https://vercel.com/docs/functions/configuring-functions/duration (the same limit
 * verified for /api/check on 2026-12-08). The places search is bounded by its own
 * timeouts (8 s live Overpass outside the launch cities); the AI call gets a deadline
 * below the function limit and is aborted (and refunded) before it.
 */
export const maxDuration = 300;
const AI_DEADLINE_MS = 270_000;

/** The JSON body is a handful of small fields. */
const MAX_BODY_BYTES = 16 * 1024;

/**
 * `place` says where the search started ("gps" or a launch city's centre, never
 * coordinates): with the choices it is remembered on a user's trip for the next request.
 */
const Body = NowInput.extend({
  locale: z.string().max(8).optional(),
  place: NowPlace.optional(),
});

type RouteError =
  | NowError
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
  no_credit: 402,
  pass_other_city: 402,
  fair_use: 402,
  rate_limited: 429,
  budget_free_paused: 503,
  budget_all_paused: 503,
  places_failed: 502,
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

async function parseBody(
  request: Request,
): Promise<z.infer<typeof Body> | "bad_request" | "too_large"> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return "too_large";
  let text: string;
  try {
    text = await request.text();
  } catch {
    return "bad_request";
  }
  if (text.length > MAX_BODY_BYTES) return "too_large";
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return "bad_request";
  }
  const parsed = Body.safeParse(json);
  return parsed.success ? parsed.data : "bad_request";
}

/**
 * POST /api/now (JSON: `lat`, `lng`, `budget` "1"|"2"|"3", `energy`, `group`,
 * `stroller`, `intent`, optional `hoursFree` 1–12, `timeZone` (IANA, used outside the
 * launch cities), `locale` and `place`). Order: app switch → beta gate → input →
 * runNow (places + weather → filter → too few? → AI rate limit → budget level +
 * reserve → AI → ID validation → settle). The coordinates are never logged or stored.
 * Answers `{ result: NowResult }` (a proposal, or `{ requestId: null, tooFew: true,
 * suggestion }`) or `{ error, passCity? }` with a status per code.
 */
export async function POST(request: Request) {
  assertAppEnabled();
  // Everything after the switch answers JSON, never Next's HTML error page.
  try {
    const access = await getAppAccess();
    if (access.kind === "signed-out") return fail("unauthenticated");
    if (access.kind === "closed") return fail("closed");
    const { actor } = access;

    const body = await parseBody(request);
    if (typeof body === "string") return fail(body);
    const { locale, place, ...input } = body;

    const ip = clientIpFrom(request.headers);
    const deps = {
      ...(await getNowDeps({
        scriptHeader: request.headers.get(TEST_AI_SCRIPT_HEADER),
        signal: AbortSignal.any([
          request.signal,
          AbortSignal.timeout(AI_DEADLINE_MS),
        ]),
      })),
      // Taken by runNow right before the credit, so the free outcomes (places
      // failure, too few) never consume it.
      allowAi: () => allowAiRequest(actor, ip),
    };
    const outcome = await runNow(
      {
        ...input,
        actor,
        locale:
          locale && hasLocale(routing.locales, locale)
            ? locale
            : actor.kind === "user"
              ? actor.locale
              : routing.defaultLocale,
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
    if (actor.kind === "user" && outcome.result.requestId !== null) {
      // The next request of this trip starts from these choices (one tap). Anonymous
      // visitors keep them in their browser instead.
      try {
        await saveNowDefaults(
          actor.userId,
          outcome.result.requestId,
          {
            budget: input.budget,
            energy: input.energy,
            group: input.group,
            stroller: input.stroller,
            intent: input.intent,
            hoursFree:
              input.hoursFree === undefined
                ? null
                : Math.round(input.hoursFree),
            place: place ?? null,
          },
          await getDb(),
        );
      } catch (error) {
        // Remembering is a convenience: the proposal is still answered.
        logError("now", "saving defaults failed", error);
      }
    }
    return Response.json({ result: outcome.result }, { headers: NO_STORE });
  } catch (error) {
    logError("now", "request failed", error);
    return fail("server_error");
  }
}
