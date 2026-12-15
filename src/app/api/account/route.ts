import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { serverEnv } from "@/env/server";
import { routing } from "@/i18n/routing";
import { deleteAccount } from "@/server/account/delete";
import { assertAppEnabled } from "@/server/app-enabled";
import { activeAuthMode, STUB_USER_COOKIE } from "@/server/auth/mode";
import { users } from "@/server/db/schema";
import { getDb } from "@/server/db/client";
import { createMailer } from "@/server/email/mailer";
import { syncPassReminders, turnOffPassReminders } from "@/server/email/notify";
import { getNotifyDeps } from "@/server/email/runtime";
import { getAppAccess } from "@/server/invites/gate";
import { logError } from "@/server/log";
import { photoStoreForDeletion } from "@/server/photos/runtime";
import { ANON_COOKIE, INVITE_COOKIE } from "@/server/signed-cookie";

const NO_STORE = { "Cache-Control": "no-store" };

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: NO_STORE });
}

/** The signed-in user of an open app session, or an error response. */
async function signedInUser() {
  const access = await getAppAccess();
  if (access.kind === "signed-out") return fail("unauthenticated", 401);
  if (access.kind === "closed") return fail("closed", 403);
  if (access.actor.kind !== "user") return fail("account_required", 403);
  return access.actor;
}

async function deleteIdentity(clerkUserId: string) {
  if (activeAuthMode(serverEnv) !== "clerk") return;
  const { clerkClient } = await import("@clerk/nextjs/server");
  // Deleting the user also ends all of its sessions.
  await (await clerkClient()).users.deleteUser(clerkUserId);
}

const Patch = z
  .object({
    locale: z.enum(routing.locales).optional(),
    passReminders: z.boolean().optional(),
  })
  .strict();

/**
 * PATCH /api/account `{ locale?, passReminders? }`: the account page's settings. Turning
 * reminders off cancels the scheduled "pass ends soon" email; turning them on schedules
 * it for a live pass.
 */
export async function PATCH(request: Request) {
  assertAppEnabled();
  try {
    const actor = await signedInUser();
    if (actor instanceof Response) return actor;
    const parsed = Patch.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail("bad_request", 400);
    const { locale, passReminders } = parsed.data;
    const db = await getDb();
    if (locale) {
      await db.update(users).set({ locale }).where(eq(users.id, actor.userId));
    }
    if (passReminders === false) {
      await turnOffPassReminders(actor.userId, await getNotifyDeps());
    } else if (passReminders === true) {
      await db
        .update(users)
        .set({ passReminders: true })
        .where(eq(users.id, actor.userId));
      await syncPassReminders(actor.userId, await getNotifyDeps());
    }
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    logError("account", "settings update failed", error);
    return fail("server_error", 500);
  }
}

/**
 * DELETE /api/account `{ confirm: true }`: deletes the account and all its data
 * (deleteAccount), then ends the session: Clerk's sessions end with the deleted user;
 * the app's own cookies (and the auth stub's) are cleared here.
 */
export async function DELETE(request: Request) {
  assertAppEnabled();
  try {
    const actor = await signedInUser();
    if (actor instanceof Response) return actor;
    const body = (await request.json().catch(() => null)) as {
      confirm?: unknown;
    } | null;
    if (body?.confirm !== true) return fail("bad_request", 400);
    const mailer = createMailer(serverEnv);
    await deleteAccount(actor.userId, {
      db: await getDb(),
      photos: photoStoreForDeletion(),
      cancelScheduled: (id) => mailer.cancelScheduled(id),
      deleteIdentity,
    });
    const jar = await cookies();
    for (const name of [ANON_COOKIE, INVITE_COOKIE, STUB_USER_COOKIE]) {
      jar.delete(name);
    }
    return Response.json({ deleted: true }, { headers: NO_STORE });
  } catch (error) {
    logError("account", "delete failed", error);
    return fail("server_error", 500);
  }
}
