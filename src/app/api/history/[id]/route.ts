import { z } from "zod";
import { assertAppEnabled } from "@/server/app-enabled";
import { getDb } from "@/server/db/client";
import { deleteHistoryItem } from "@/server/history/service";
import { getAppAccess } from "@/server/invites/gate";
import { logError } from "@/server/log";
import { photoStoreForDeletion } from "@/server/photos/runtime";

const NO_STORE = { "Cache-Control": "no-store" };
const RequestId = z.uuid();

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/**
 * DELETE /api/history/:id: deletes one history item of the caller, with its photo and
 * shared verdict. 404 for anyone else's id (ids cannot be probed).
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
    const { actor } = access;
    const id = RequestId.safeParse((await params).id);
    if (!id.success) return fail("bad_request", 400);
    const owner =
      actor.kind === "user"
        ? { userId: actor.userId }
        : { anonId: actor.anonId };
    const deleted = await deleteHistoryItem(owner, id.data, {
      db: await getDb(),
      photos: photoStoreForDeletion(),
    });
    if (!deleted) return fail("not_found", 404);
    return Response.json({ deleted: true }, { headers: NO_STORE });
  } catch (error) {
    logError("history", "delete failed", error);
    return fail("server_error", 500);
  }
}
