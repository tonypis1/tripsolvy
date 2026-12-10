import { connection } from "next/server";
import { serverEnv } from "@/env/server";
import { bearerMatches } from "@/server/cron-auth";
import { getDb } from "@/server/db/client";
import { logError, logInfo } from "@/server/log";
import { overpassEndpoints } from "@/server/places/overpass";
import { refreshStalestCity } from "@/server/places/refresh";

const noStore = { "Cache-Control": "no-store" };

/**
 * Vercel Hobby allows at most 300 s per function (fluid compute, the default):
 * https://vercel.com/docs/functions/configuring-functions/duration (checked 2026-12-08).
 * The refresh stops trying Overpass after 270 s.
 */
export const maxDuration = 300;

// Called daily by Vercel Cron (vercel.json), which sends
// `Authorization: Bearer ${CRON_SECRET}`. Refreshes the local OpenStreetMap copy of
// one launch city, normally the one refreshed least recently (D42). A failure keeps the
// old rows; a city that keeps failing is retried, but the rotation moves on to the other
// overdue cities on the other days (see `pickRefreshCity`).
export async function GET(request: Request) {
  // Never prerendered or cached: runs per request.
  await connection();

  if (
    !bearerMatches(request.headers.get("authorization"), serverEnv.CRON_SECRET)
  ) {
    return Response.json(
      { error: "unauthorized" },
      { status: 401, headers: noStore },
    );
  }

  try {
    const result = await refreshStalestCity({
      db: await getDb(),
      urls: overpassEndpoints(serverEnv.OVERPASS_URL),
    });
    logInfo(
      "cron",
      `places refresh ${result.city}: ${result.upserted} upserted, ${result.deleted} deleted`,
    );
    return Response.json(result, { headers: noStore });
  } catch (error) {
    logError("cron", "places refresh failed", error);
    return Response.json(
      { error: "refresh_failed" },
      { status: 500, headers: noStore },
    );
  }
}
