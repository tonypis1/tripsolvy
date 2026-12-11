import { assertAppEnabled } from "@/server/app-enabled";
import { getDb } from "@/server/db/client";
import { deleteAllHistory } from "@/server/history/service";
import { getAppAccess } from "@/server/invites/gate";
import { logError } from "@/server/log";
import { photoStoreForDeletion } from "@/server/photos/runtime";

const NO_STORE = { "Cache-Control": "no-store" };

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/**
 * DELETE /api/history: deletes all of the caller's history (requests, their photos and
 * shared verdicts). Same beta gate as the pages: signed out → 401, closed → 403.
 */
export async function DELETE() {
  assertAppEnabled();
  try {
    const access = await getAppAccess();
    if (access.kind === "signed-out") return fail("unauthenticated", 401);
    if (access.kind === "closed") return fail("closed", 403);
    const { actor } = access;
    const owner =
      actor.kind === "user"
        ? { userId: actor.userId }
        : { anonId: actor.anonId };
    const deleted = await deleteAllHistory(owner, {
      db: await getDb(),
      photos: photoStoreForDeletion(),
    });
    return Response.json({ deleted }, { headers: NO_STORE });
  } catch (error) {
    logError("history", "delete all failed", error);
    return fail("server_error", 500);
  }
}
