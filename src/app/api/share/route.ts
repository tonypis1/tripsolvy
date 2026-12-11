import { z } from "zod";
import { assertAppEnabled } from "@/server/app-enabled";
import { getDb } from "@/server/db/client";
import { getAppAccess } from "@/server/invites/gate";
import { logError } from "@/server/log";
import { createShare } from "@/server/share/service";

const NO_STORE = { "Cache-Control": "no-store" };
const Body = z.object({ requestId: z.uuid() });

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/**
 * POST /api/share `{ requestId }` → `{ id }`: shares one of the caller's completed
 * Checks (the same id when it is already shared). 404 for anyone else's request.
 */
export async function POST(request: Request) {
  assertAppEnabled();
  let body: z.infer<typeof Body>;
  try {
    const parsed = Body.safeParse(await request.json());
    if (!parsed.success) return fail("bad_request", 400);
    body = parsed.data;
  } catch {
    return fail("bad_request", 400);
  }
  try {
    const access = await getAppAccess();
    if (access.kind === "signed-out") return fail("unauthenticated", 401);
    if (access.kind === "closed") return fail("closed", 403);
    const { actor } = access;
    const owner =
      actor.kind === "user"
        ? { userId: actor.userId }
        : { anonId: actor.anonId };
    const shared = await createShare(owner, body.requestId, {
      db: await getDb(),
      now: () => new Date(),
    });
    if (!shared) return fail("not_found", 404);
    return Response.json(shared, { headers: NO_STORE });
  } catch (error) {
    logError("share", "create failed", error);
    return fail("server_error", 500);
  }
}
