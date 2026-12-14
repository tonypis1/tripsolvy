import { sql } from "drizzle-orm";
import type { CityCode } from "@/config/cities";
import type { PurchaseProduct } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { logError } from "@/server/log";
import {
  PASS_REMINDER_LEAD_MS,
  productPriceEur,
  type AppMailer,
  type EmailLocale,
} from "./mailer";

/**
 * When the product emails go out (Task 20). The mailer renders and sends; this module
 * decides who gets what, from the database:
 * - welcome: after the invite is redeemed;
 * - receipt: after a paid test Checkout Session;
 * - pass expiring: one scheduled email per activated Trip Pass, kept in step with the
 *   pass and the user's choice by `syncPassReminders` (scheduled when a pass is live and
 *   reminders are on; cancelled when it is revoked, made fresh again, or turned off).
 */
export type NotifyDeps = {
  db: Db;
  mailer: Pick<
    AppMailer,
    "sendWelcome" | "sendReceipt" | "schedulePassExpiring" | "cancelScheduled"
  >;
  /** The account's email address (Clerk), or null when it has none. */
  resolveEmail: (clerkUserId: string) => Promise<string | null>;
  /** The site origin, without a trailing slash. */
  siteUrl: string;
  now: () => Date;
};

type Rows<T> = { rows: T[] };

type Recipient = { clerkUserId: string; locale: EmailLocale };

async function recipient(db: Db, userId: string): Promise<Recipient | null> {
  const result = (await db.execute(sql`
    select clerk_user_id as "clerkUserId", locale from users
    where id = ${userId} and deleted_at is null
  `)) as unknown as Rows<Recipient>;
  return result.rows[0] ?? null;
}

const appUrl = (deps: NotifyDeps, locale: EmailLocale) =>
  `${deps.siteUrl}/${locale}/app`;

/** The welcome email, in the user's language. Nothing when there is no address. */
export async function sendWelcomeEmail(
  userId: string,
  deps: NotifyDeps,
): Promise<void> {
  const who = await recipient(deps.db, userId);
  if (!who) return;
  const to = await deps.resolveEmail(who.clerkUserId);
  if (!to) return;
  await deps.mailer.sendWelcome({
    to,
    locale: who.locale,
    appUrl: appUrl(deps, who.locale),
  });
}

/** The test-purchase receipt, in the user's language. */
export async function sendReceiptEmail(
  userId: string,
  product: PurchaseProduct,
  deps: NotifyDeps,
): Promise<void> {
  const who = await recipient(deps.db, userId);
  if (!who) return;
  const to = await deps.resolveEmail(who.clerkUserId);
  if (!to) return;
  await deps.mailer.sendReceipt({
    to,
    locale: who.locale,
    product,
    amountEur: productPriceEur(product),
    appUrl: appUrl(deps, who.locale),
  });
}

type PassRow = {
  id: string;
  expiresAt: Date | string;
  cityCode: CityCode | null;
  reminderEmailId: string | null;
  schedule: boolean;
};

/**
 * Brings the user's Trip Pass reminders in line with the passes. Idempotent: run it
 * after every Now/Check request, after a revocation, an opt-out or a deletion.
 * Each id is written or cleared with a conditional update, so two concurrent runs never
 * leave a reminder that nobody can cancel (the loser cancels what it scheduled).
 */
export async function syncPassReminders(
  userId: string,
  deps: NotifyDeps,
): Promise<void> {
  const now = deps.now();
  const earliest = new Date(now.getTime() + PASS_REMINDER_LEAD_MS);
  const result = (await deps.db.execute(sql`
    select e.id, e.expires_at as "expiresAt", e.city_code as "cityCode",
      e.reminder_email_id as "reminderEmailId",
      (e.reminder_email_id is null) as schedule
    from entitlements e join users u on u.id = e.user_id
    where e.user_id = ${userId} and e.kind = 'trip_pass'
      and (
        (e.reminder_email_id is null and u.pass_reminders and u.deleted_at is null
          and e.activated_at is not null and e.revoked_at is null
          and e.expires_at > ${earliest.toISOString()}::timestamptz)
        or (e.reminder_email_id is not null and (not u.pass_reminders
          or u.deleted_at is not null or e.activated_at is null
          or e.revoked_at is not null))
      )
  `)) as unknown as Rows<PassRow>;
  if (result.rows.length === 0) return;

  for (const pass of result.rows) {
    if (!pass.schedule) {
      await cancelOne(pass.id, pass.reminderEmailId!, deps);
      continue;
    }
    const who = await recipient(deps.db, userId);
    if (!who) return;
    const to = await deps.resolveEmail(who.clerkUserId);
    if (!to) return;
    const id = await deps.mailer.schedulePassExpiring({
      to,
      locale: who.locale,
      expiresAt: new Date(pass.expiresAt),
      city: pass.cityCode,
      appUrl: appUrl(deps, who.locale),
      optOutUrl: `${appUrl(deps, who.locale)}/account/reminders`,
    });
    const stored = (await deps.db.execute(sql`
      update entitlements set reminder_email_id = ${id}
      where id = ${pass.id} and reminder_email_id is null
      returning id
    `)) as unknown as Rows<{ id: string }>;
    if (stored.rows.length === 0) await deps.mailer.cancelScheduled(id);
  }
}

async function cancelOne(
  entitlementId: string,
  emailId: string,
  deps: NotifyDeps,
) {
  const cleared = (await deps.db.execute(sql`
    update entitlements set reminder_email_id = null
    where id = ${entitlementId} and reminder_email_id = ${emailId}
    returning id
  `)) as unknown as Rows<{ id: string }>;
  if (cleared.rows.length === 0) return;
  try {
    await deps.mailer.cancelScheduled(emailId);
  } catch (error) {
    // Already sent or already cancelled: nothing left to stop.
    logError("email", "pass reminder cancel failed", error);
  }
}

/** The opt-out link and the account toggle: reminders off, the scheduled one cancelled. */
export async function turnOffPassReminders(
  userId: string,
  deps: NotifyDeps,
): Promise<void> {
  await deps.db.execute(
    sql`update users set pass_reminders = false where id = ${userId}`,
  );
  await syncPassReminders(userId, deps);
}

/**
 * Runs one email job without ever failing the caller (they run after the response):
 * a failure is logged by name only, never with the address.
 */
export async function runEmailJob(
  label: string,
  job: () => Promise<void>,
): Promise<void> {
  try {
    await job();
  } catch (error) {
    logError("email", `${label} failed`, error);
  }
}
