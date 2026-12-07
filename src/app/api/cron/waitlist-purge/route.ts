import { SeverityNumber } from "@opentelemetry/api-logs";
import { connection } from "next/server";
import { serverEnv } from "@/env/server";
import { bearerMatches } from "@/server/cron-auth";
import { logError } from "@/server/log";
import { emitPostHogLog } from "@/server/posthog-log";
import { getPurgeDeps } from "@/server/waitlist/runtime";
import { purgeUnconfirmed } from "@/server/waitlist/service";

const noStore = { "Cache-Control": "no-store" };

// Called daily by Vercel Cron (vercel.json), which sends
// `Authorization: Bearer ${CRON_SECRET}`. Deletes unconfirmed sign-ups older than 7 days.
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
    const deleted = await purgeUnconfirmed(await getPurgeDeps());
    await emitPostHogLog("waitlist_purge_completed", SeverityNumber.INFO, {
      deleted,
    });
    return Response.json({ deleted }, { headers: noStore });
  } catch (error) {
    logError("cron", "waitlist purge failed", error);
    return Response.json(
      { error: "purge_failed" },
      { status: 500, headers: noStore },
    );
  }
}
