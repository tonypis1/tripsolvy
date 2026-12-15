import { exportAccount } from "@/server/account/export";
import { assertAppEnabled } from "@/server/app-enabled";
import { getDb } from "@/server/db/client";
import { getAppAccess } from "@/server/invites/gate";
import { logError } from "@/server/log";

const NO_STORE = { "Cache-Control": "no-store" };

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/**
 * GET /api/account/export: the signed-in user's data as a JSON download (Task 21).
 * Same gate as the pages; anonymous first-use sessions have no account to export.
 */
export async function GET() {
  assertAppEnabled();
  try {
    const access = await getAppAccess();
    if (access.kind === "signed-out") return fail("unauthenticated", 401);
    if (access.kind === "closed") return fail("closed", 403);
    if (access.actor.kind !== "user") return fail("account_required", 403);
    const data = await exportAccount(access.actor.userId, await getDb());
    if (!data) return fail("not_found", 404);
    const day = new Date().toISOString().slice(0, 10);
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        ...NO_STORE,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="account-export-${day}.json"`,
      },
    });
  } catch (error) {
    logError("account", "export failed", error);
    return fail("server_error", 500);
  }
}
