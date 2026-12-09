import { z } from "zod";
import { assertAppEnabled } from "@/server/app-enabled";
import { getActor } from "@/server/auth/actor";
import { getDb } from "@/server/db/client";
import { FEEDBACK_VALUES } from "@/server/db/schema";
import { logError } from "@/server/log";
import { setFeedback } from "@/server/requests/feedback";

const NO_STORE = { "Cache-Control": "no-store" };

const Body = z.object({ feedback: z.enum(FEEDBACK_VALUES) });
const RequestId = z.uuid();

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/**
 * POST /api/requests/:id/feedback `{ feedback: "up" | "down" }`: thumbs on a Check
 * result. Only the owner of the request can write it (404 for anyone else, so ids
 * cannot be probed).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  assertAppEnabled();
  try {
    const actor = await getActor();
    if (!actor) return fail("unauthenticated", 401);

    const id = RequestId.safeParse((await params).id);
    const body = Body.safeParse(await request.json().catch(() => null));
    if (!id.success || !body.success) return fail("bad_request", 400);

    const saved = await setFeedback(
      actor,
      id.data,
      body.data.feedback,
      await getDb(),
    );
    if (!saved) return fail("not_found", 404);
    return Response.json(
      { feedback: body.data.feedback },
      { headers: NO_STORE },
    );
  } catch (error) {
    logError("feedback", "request failed", error);
    return fail("server_error", 500);
  }
}
