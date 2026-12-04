import { connection } from "next/server";
import { serverEnv } from "@/env/server";

export async function GET() {
  // Opt out of prerendering so the commit is read per request, not at build time.
  await connection();

  return Response.json(
    {
      status: "ok",
      commit: serverEnv.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
