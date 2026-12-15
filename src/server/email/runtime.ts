import "server-only";
import { after } from "next/server";
import { serverEnv } from "@/env/server";
import { getSiteUrl } from "@/lib/site-url";
import { activeAuthMode } from "@/server/auth/mode";
import { getDb } from "@/server/db/client";
import { createMailer } from "./mailer";
import { runEmailJob, type NotifyDeps } from "./notify";

/**
 * The account's primary email address. Identity lives in Clerk (only its user id is in
 * the database), so it is read from the Backend API at send time and never stored.
 * The local auth stub has no addresses: a fixed `.invalid` one, for the log transport.
 */
async function resolveEmail(clerkUserId: string): Promise<string | null> {
  const mode = activeAuthMode(serverEnv);
  if (mode === "stub") return `${clerkUserId}@stub.invalid`;
  if (mode !== "clerk") return null;
  const { clerkClient } = await import("@clerk/nextjs/server");
  const client = await clerkClient();
  const user = await client.users.getUser(clerkUserId);
  return user.primaryEmailAddress?.emailAddress ?? null;
}

/** Production wiring of the email triggers (notify.ts). */
export async function getNotifyDeps(): Promise<NotifyDeps> {
  return {
    db: await getDb(),
    mailer: createMailer(serverEnv),
    resolveEmail,
    siteUrl: getSiteUrl().replace(/\/$/, ""),
    now: () => new Date(),
  };
}

/** Runs an email job after the response; a failure is logged, never thrown. */
export function afterEmail(
  label: string,
  job: (deps: NotifyDeps) => Promise<void>,
): void {
  after(() => runEmailJob(label, async () => job(await getNotifyDeps())));
}
