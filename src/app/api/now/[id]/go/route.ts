import { z } from "zod";
import { assertAppEnabled } from "@/server/app-enabled";
import { getDb } from "@/server/db/client";
import { getAppAccess } from "@/server/invites/gate";
import { logError } from "@/server/log";
import { markGo } from "@/server/now/go";

const NO_STORE = { "Cache-Control": "no-store" };

const Body = z.object({ placeId: z.string().min(1).max(64) });
const RequestId = z.uuid();

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/**
 * POST /api/now/:id/go `{ placeId }`: the traveller accepted a proposal. Sets `go_at`
 * once (idempotent: a second Go answers 200 and changes nothing), which counts as
 * `NOW_MINUTES_SAVED_PER_GO` minutes saved. 404 unless the request is the actor's
 * completed Now request and proposed that place, so ids cannot be probed. Same beta
 * gate as the pages: signed out → 401, a user without a live invite → 403 `closed`.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  assertAppEnabled();
  try {
    const access = await getAppAccess();
    if (access.kind === "signed-out") return fail("unauthenticated", 401);
    if (access.kind === "closed") return fail("closed", 403);
    const { actor } = access;

    const id = RequestId.safeParse((await params).id);
    const body = Body.safeParse(await request.json().catch(() => null));
    if (!id.success || !body.success) return fail("bad_request", 400);

    const marked = await markGo(
      actor,
      id.data,
      body.data.placeId,
      new Date(),
      await getDb(),
    );
    if (!marked) return fail("not_found", 404);
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    logError("now", "go failed", error);
    return fail("server_error", 500);
  }
}
