import { connection } from "next/server";
import { serverEnv } from "@/env/server";
import { activeAuthMode } from "@/server/auth/mode";
import { getDb } from "@/server/db/client";
import { newInviteCode } from "@/server/invites/codes";
import { createInviteRepository } from "@/server/invites/repository";

/**
 * E2e only: creates an invite (no waitlist row) and returns its code. Answers 404
 * unless the app runs with the auth stub, which the environment schema refuses on
 * Vercel, so this never exists on a preview or in production.
 */
export async function POST() {
  await connection();
  const onVercel = Boolean(serverEnv.VERCEL || serverEnv.VERCEL_ENV);
  if (activeAuthMode(serverEnv) !== "stub" || onVercel) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  const { code, codeHash } = newInviteCode();
  await createInviteRepository(await getDb()).insertInvite(codeHash, null);
  return Response.json({ code }, { headers: { "Cache-Control": "no-store" } });
}
