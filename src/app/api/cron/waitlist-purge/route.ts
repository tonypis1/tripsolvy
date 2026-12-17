import { connection } from "next/server";
import { serverEnv } from "@/env/server";
import { purgeAnonymousUse } from "@/server/anon/purge";
import { getAnonPurgeDeps } from "@/server/anon/runtime";
import { bearerMatches } from "@/server/cron-auth";
import { logError } from "@/server/log";
import { getPurgeDeps } from "@/server/waitlist/runtime";
import { purgeUnconfirmed } from "@/server/waitlist/service";

const noStore = { "Cache-Control": "no-store" };

/** The number of rows a purge deleted, or null after logging its failure. */
async function attempt(
  failure: string,
  purge: () => Promise<number>,
): Promise<number | null> {
  try {
    return await purge();
  } catch (error) {
    logError("cron", failure, error);
    return null;
  }
}

// Called daily by Vercel Cron (vercel.json), which sends
// `Authorization: Bearer ${CRON_SECRET}`. The daily deletions of the privacy notice:
// - unconfirmed waitlist sign-ups older than 7 days;
// - once the beta has ended (`BETA.endsAt`), use without an account.
// They share one job because Vercel Hobby runs crons once a day at most. Each runs even
// when the other fails; any failure answers 500 and the next run tries again.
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

  const deleted = await attempt("waitlist purge failed", async () =>
    purgeUnconfirmed(await getPurgeDeps()),
  );
  const anonymousSessions = await attempt("anonymous purge failed", async () =>
    purgeAnonymousUse(await getAnonPurgeDeps()),
  );
  if (deleted === null || anonymousSessions === null) {
    return Response.json(
      { error: "purge_failed" },
      { status: 500, headers: noStore },
    );
  }
  return Response.json({ deleted, anonymousSessions }, { headers: noStore });
}
