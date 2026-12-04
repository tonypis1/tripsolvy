import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { waitlist, waitlistSuppressions } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import type { ClaimSendInput, TokenStatus, WaitlistRepository } from "./types";

// Rules for every method below (Neon HTTP has no interactive transactions):
// each write is ONE SQL statement, so it is atomic on its own and concurrent callers
// are serialized by Postgres row locks. Never call db.transaction() here.

const ts = (date: Date) => sql`${date.toISOString()}::timestamptz`;

// Same value as hashEmail() in normalize.ts: emails are stored normalized and
// ASCII-only, so sha256 over their UTF-8 bytes matches Node's createHash("sha256").
const emailHashSql = (column: string) =>
  sql.raw(`encode(sha256(convert_to(${column}, 'UTF8')), 'hex')`);

/**
 * Runs a query and replaces any failure with a scrubbed error. Drizzle's error message
 * embeds the query params (email, token hash, IP hash) and Postgres `detail` echoes
 * the row, so neither may reach logs: only the SQLSTATE code is kept.
 */
async function scrubbed<T>(query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (error) {
    throw new Error("waitlist_db_error", {
      cause: { code: sqlState(error) },
    });
  }
}

function sqlState(error: unknown): string | undefined {
  for (let current = error, depth = 0; current && depth < 5; depth += 1) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** Both drivers (Neon HTTP, PGlite) return `{ rows }` from `db.execute`. */
function rowsOf<T>(result: unknown): T[] {
  return (result as { rows: T[] }).rows;
}

export function createWaitlistRepository(db: Db): WaitlistRepository {
  const queries: WaitlistRepository = {
    async claimSend(input: ClaimSendInput) {
      const windowExpired = sql`(${waitlist.sendsWindowStart} is null or ${waitlist.sendsWindowStart} <= ${ts(input.windowCutoff)})`;

      // Insert, or update the existing row only when a send is allowed. Under a race
      // the second statement waits on the row lock, then re-checks `setWhere` against
      // the row the first one just wrote (lastSentAt = now): the cooldown fails, no
      // row is returned, and only one caller sends an email.
      const claimed = await db
        .insert(waitlist)
        .values({
          email: input.email,
          locale: input.locale,
          nextCity: input.nextCity,
          travelParty: input.travelParty,
          tokenHash: input.tokenHash,
          tokenExpiresAt: input.tokenExpiresAt,
          lastSentAt: input.now,
          sends24h: 1,
          sendsWindowStart: input.now,
          consentTextVersion: input.consentTextVersion,
          ipHash: input.ipHash,
          createdAt: input.now,
        })
        .onConflictDoUpdate({
          target: waitlist.email,
          set: {
            locale: sql`excluded.locale`,
            nextCity: sql`excluded.next_city`,
            travelParty: sql`excluded.travel_party`,
            tokenHash: sql`excluded.token_hash`,
            tokenExpiresAt: sql`excluded.token_expires_at`,
            lastSentAt: sql`excluded.last_sent_at`,
            sends24h: sql`case when ${windowExpired} then 1 else ${waitlist.sends24h} + 1 end`,
            sendsWindowStart: sql`case when ${windowExpired} then excluded.sends_window_start else ${waitlist.sendsWindowStart} end`,
            consentTextVersion: sql`excluded.consent_text_version`,
            ipHash: sql`excluded.ip_hash`,
          },
          setWhere: sql`${waitlist.confirmedAt} is null
            and (${waitlist.lastSentAt} is null or ${waitlist.lastSentAt} <= ${ts(input.cooldownCutoff)})
            and (${windowExpired} or ${waitlist.sends24h} < ${input.maxSendsPerWindow})`,
        })
        .returning({ id: waitlist.id });

      return claimed.length > 0;
    },

    async confirmByTokenHash(tokenHash, now) {
      // One statement: confirming and lifting the suppression succeed or fail together.
      const result = await db.execute(sql`
        with confirmed as (
          update ${waitlist}
          -- The IP hash only serves abuse control at sign-up: drop it once confirmed.
          set confirmed_at = ${ts(now)}, ip_hash = null
          where token_hash = ${tokenHash}
            and confirmed_at is null
            and token_expires_at > ${ts(now)}
          returning email
        ), lifted as (
          delete from ${waitlistSuppressions}
          where email_hash in (select ${emailHashSql("email")} from confirmed)
        )
        select email from confirmed
      `);
      return rowsOf<{ email: string }>(result)[0]?.email ?? null;
    },

    // Deterministic: token_hash is unique, so at most one row can match.
    async tokenStatus(tokenHash, now): Promise<TokenStatus> {
      const [row] = await db
        .select({
          confirmedAt: waitlist.confirmedAt,
          tokenExpiresAt: waitlist.tokenExpiresAt,
        })
        .from(waitlist)
        .where(eq(waitlist.tokenHash, tokenHash))
        .limit(1);
      if (!row) return "invalid";
      if (row.confirmedAt) return "already_confirmed";
      return row.tokenExpiresAt <= now ? "expired" : "invalid";
    },

    async unsubscribeByTokenHash(tokenHash) {
      // One statement: the row is never deleted without its suppression being stored.
      const result = await db.execute(sql`
        with deleted as (
          delete from ${waitlist}
          where token_hash = ${tokenHash}
          returning email
        ), suppressed as (
          insert into ${waitlistSuppressions} (email_hash)
          select ${emailHashSql("email")} from deleted
          on conflict do nothing
        )
        select count(*)::int as deleted from deleted
      `);
      return (rowsOf<{ deleted: number }>(result)[0]?.deleted ?? 0) > 0;
    },

    async deleteUnconfirmedCreatedBefore(cutoff) {
      const deleted = await db
        .delete(waitlist)
        .where(
          and(isNull(waitlist.confirmedAt), lt(waitlist.createdAt, cutoff)),
        )
        .returning({ id: waitlist.id });
      return deleted.length;
    },
  };

  return {
    claimSend: (input) => scrubbed(() => queries.claimSend(input)),
    confirmByTokenHash: (tokenHash, now) =>
      scrubbed(() => queries.confirmByTokenHash(tokenHash, now)),
    tokenStatus: (tokenHash, now) =>
      scrubbed(() => queries.tokenStatus(tokenHash, now)),
    unsubscribeByTokenHash: (tokenHash) =>
      scrubbed(() => queries.unsubscribeByTokenHash(tokenHash)),
    deleteUnconfirmedCreatedBefore: (cutoff) =>
      scrubbed(() => queries.deleteUnconfirmedCreatedBefore(cutoff)),
  };
}
