import { z } from "zod";
import { assertAppEnabled } from "@/server/app-enabled";
import { getDb } from "@/server/db/client";
import { getAppAccess } from "@/server/invites/gate";
import { logError } from "@/server/log";
import { deleteShare } from "@/server/share/service";

const NO_STORE = { "Cache-Control": "no-store" };
const ShareId = z.uuid();

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/**
 * DELETE /api/share/:id: stops one of the caller's shares (the page then answers 404).
 * 404 for anyone else's id.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  assertAppEnabled();
  try {
    const access = await getAppAccess();
    if (access.kind === "signed-out") return fail("unauthenticated", 401);
    if (access.kind === "closed") return fail("closed", 403);
    const id = ShareId.safeParse((await params).id);
    if (!id.success) return fail("bad_request", 400);
    const { actor } = access;
    const owner =
      actor.kind === "user"
        ? { userId: actor.userId }
        : { anonId: actor.anonId };
    const deleted = await deleteShare(owner, id.data, {
      db: await getDb(),
      now: () => new Date(),
    });
    if (!deleted) return fail("not_found", 404);
    return Response.json({ deleted: true }, { headers: NO_STORE });
  } catch (error) {
    logError("share", "delete failed", error);
    return fail("server_error", 500);
  }
}
