import { connection } from "next/server";
import { env } from "@/env";

export async function GET() {
  // Opt out of prerendering so the commit is read per request, not at build time.
  await connection();

  return Response.json(
    { status: "ok", commit: env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
