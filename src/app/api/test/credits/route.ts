import { connection } from "next/server";
import { serverEnv } from "@/env/server";
import { activeAuthMode } from "@/server/auth/mode";
import { adjustCredits } from "@/server/billing/entitlements";
import { getDb } from "@/server/db/client";
import { getAppAccess } from "@/server/invites/gate";

/**
 * E2e only: takes all the free Now and Check credits of the signed-in stub user, so a
 * test reaches the paywall without spending requests. Answers 404 unless the app runs
 * with the auth stub, which the environment schema refuses on Vercel.
 */
export async function POST() {
  await connection();
  const onVercel = Boolean(serverEnv.VERCEL || serverEnv.VERCEL_ENV);
  if (activeAuthMode(serverEnv) !== "stub" || onVercel) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  const access = await getAppAccess();
  if (access.kind !== "open" || access.actor.kind !== "user") {
    return Response.json({ error: "unauthenticated" }, { status: 401 });
  }
  const deps = { db: await getDb(), now: () => new Date() };
  const { userId } = access.actor;
  // More than any free grant holds: revoke takes only what is there.
  const now = await adjustCredits(userId, "revoke", "now", 1000, deps);
  const check = await adjustCredits(userId, "revoke", "check", 1000, deps);
  return Response.json(
    { revoked: { now, check } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
