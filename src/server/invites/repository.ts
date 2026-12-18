import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { FREE_TIER } from "@/config/pricing";
import { anonSessions, invites, waitlist } from "@/server/db/schema";
import type { WaitlistLocale } from "@/server/db/schema";
import type { Db } from "@/server/db/types";

export type InviteState = "open" | "redeemed" | "revoked";
export type RedeemResult = "redeemed" | "already_yours" | "invalid";

export type InviteRepository = {
  /** Confirmed waitlist rows among these (normalized) emails. */
  findConfirmedWaitlist(
    emails: string[],
  ): Promise<{ id: string; email: string; locale: WaitlistLocale }[]>;
  insertInvite(codeHash: string, waitlistId: string | null): Promise<void>;
  /** The waitlist ids among these that already hold an invite (in any state). */
  findInvitedWaitlistIds(waitlistIds: string[]): Promise<Set<string>>;
  /**
   * Inserts the invite only when the waitlist row holds none yet. False when it does
   * (for example a second send run started at the same time).
   */
  insertInviteIfNone(codeHash: string, waitlistId: string): Promise<boolean>;
  /**
   * Removes an invite whose email was never delivered: only while it is unredeemed and
   * has no anonymous session. True when a row was removed.
   */
  deleteUnusedInvite(codeHash: string): Promise<boolean>;
  findInvite(
    codeHash: string,
  ): Promise<{ id: string; revoked: boolean; redeemed: boolean } | null>;
  /** True when this anonymous session belongs to the invite and is not merged. */
  isLiveAnonSession(anonId: string, inviteId: string): Promise<boolean>;
  /** The new anonymous session id, or null when the code already has one (or closed). */
  claimAnonSession(inviteId: string): Promise<string | null>;
  /** Redeems the code for the user and merges its anonymous session (one statement). */
  redeem(userId: string, codeHash: string): Promise<RedeemResult>;
  /** True when the invite existed and was not revoked yet. */
  revoke(codeHash: string): Promise<boolean>;
  listInvites(): Promise<
    {
      codeHash: string;
      email: string | null;
      state: InviteState;
      createdAt: Date;
    }[]
  >;
};

type Rows<T> = { rows: T[] };

function isUniqueViolation(error: unknown): boolean {
  for (let current = error, depth = 0; current && depth < 5; depth += 1) {
    if ((current as { code?: unknown }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export function createInviteRepository(db: Db): InviteRepository {
  return {
    async findConfirmedWaitlist(emails) {
      if (emails.length === 0) return [];
      return db
        .select({
          id: waitlist.id,
          email: waitlist.email,
          locale: waitlist.locale,
        })
        .from(waitlist)
        .where(
          and(inArray(waitlist.email, emails), isNotNull(waitlist.confirmedAt)),
        );
    },

    async insertInvite(codeHash, waitlistId) {
      await db.insert(invites).values({ codeHash, waitlistId });
    },

    async findInvitedWaitlistIds(waitlistIds) {
      if (waitlistIds.length === 0) return new Set();
      const rows = await db
        .selectDistinct({ waitlistId: invites.waitlistId })
        .from(invites)
        .where(inArray(invites.waitlistId, waitlistIds));
      return new Set(rows.map((row) => row.waitlistId!));
    },

    async insertInviteIfNone(codeHash, waitlistId) {
      const result = (await db.execute(sql`
        insert into invites (code_hash, waitlist_id)
        select ${codeHash}, ${waitlistId}
        where not exists (select 1 from invites where waitlist_id = ${waitlistId})
        returning id
      `)) as unknown as Rows<{ id: string }>;
      return result.rows.length > 0;
    },

    async deleteUnusedInvite(codeHash) {
      const rows = await db
        .delete(invites)
        .where(
          and(
            eq(invites.codeHash, codeHash),
            isNull(invites.redeemedByUserId),
            sql`not exists (select 1 from anon_sessions where anon_sessions.invite_id = ${invites.id})`,
          ),
        )
        .returning({ id: invites.id });
      return rows.length > 0;
    },

    async findInvite(codeHash) {
      const [row] = await db
        .select({
          id: invites.id,
          revokedAt: invites.revokedAt,
          redeemedByUserId: invites.redeemedByUserId,
        })
        .from(invites)
        .where(eq(invites.codeHash, codeHash))
        .limit(1);
      if (!row) return null;
      return {
        id: row.id,
        revoked: row.revokedAt !== null,
        redeemed: row.redeemedByUserId !== null,
      };
    },

    async isLiveAnonSession(anonId, inviteId) {
      const [row] = await db
        .select({ id: anonSessions.id })
        .from(anonSessions)
        .where(
          and(
            eq(anonSessions.id, anonId),
            eq(anonSessions.inviteId, inviteId),
            isNull(anonSessions.mergedIntoUserId),
          ),
        )
        .limit(1);
      return Boolean(row);
    },

    async claimAnonSession(inviteId) {
      // Conditional insert: the unique invite_id makes a second (or concurrent) claim a
      // no-op, and a revoked or redeemed invite yields no row.
      const result = (await db.execute(sql`
        insert into anon_sessions (invite_id)
        select id from invites
        where id = ${inviteId} and revoked_at is null and redeemed_by_user_id is null
        on conflict (invite_id) do nothing
        returning id
      `)) as unknown as Rows<{ id: string }>;
      return result.rows[0]?.id ?? null;
    },

    async redeem(userId, codeHash) {
      // One statement (Neon HTTP has no interactive transactions). Every CTE sees the
      // same snapshot, so `mine` reports the state before this redemption:
      // - claimed: takes the open, unrevoked invite unless the user already has one;
      // - anon: marks the code's anonymous session as merged into the user;
      // - its trips and requests move to the user;
      // - used: anonymous requests that consumed the anonymous credit;
      // - grant_free: the redemption admits the user, so it grants the free tier
      //   (FREE_TIER) minus what the anonymous session used, once: only when the invite
      //   was claimed now and the user holds no free entitlement yet;
      // - debit: a user who already held a free entitlement (granted at sign-up before
      //   grants moved here) has the used credits decremented from it instead.
      try {
        const result = (await db.execute(sql`
          with claimed as (
            update invites
            set redeemed_by_user_id = ${userId}, redeemed_at = now()
            where code_hash = ${codeHash}
              and revoked_at is null
              and redeemed_by_user_id is null
              and not exists (
                select 1 from invites where redeemed_by_user_id = ${userId}
              )
            returning id
          ), anon as (
            update anon_sessions
            set merged_into_user_id = ${userId}
            where invite_id in (select id from claimed)
              and merged_into_user_id is null
            returning id
          ), moved_trips as (
            update trips set user_id = ${userId}, anon_id = null
            where anon_id in (select id from anon)
          ), moved_requests as (
            update requests set user_id = ${userId}, anon_id = null
            where anon_id in (select id from anon)
          ), used as (
            select kind from requests
            where anon_id in (select id from anon)
              and grant_source = 'anon'
              and status in ('reserved', 'completed')
          ), grant_free as (
            insert into entitlements
              (user_id, kind, credits_now, credits_check, starts_at)
            select
              ${userId},
              'free',
              greatest(
                ${FREE_TIER.now} - (select count(*) from used where kind = 'now'),
                0
              ),
              greatest(
                ${FREE_TIER.check}
                  - (select count(*) from used where kind = 'check'),
                0
              ),
              now()
            from claimed
            where not exists (
              select 1 from entitlements
              where user_id = ${userId} and kind = 'free'
            )
          ), debit as (
            update entitlements
            set
              credits_now = greatest(
                coalesce(credits_now, 0)
                  - (select count(*) from used where kind = 'now'),
                0
              ),
              credits_check = greatest(
                coalesce(credits_check, 0)
                  - (select count(*) from used where kind = 'check'),
                0
              )
            where id = (
                select id from entitlements
                where user_id = ${userId} and kind = 'free' and revoked_at is null
                order by created_at
                limit 1
              )
              and exists (select 1 from used)
          )
          select
            exists (select 1 from claimed) as claimed,
            exists (
              select 1 from invites
              where code_hash = ${codeHash}
                and redeemed_by_user_id = ${userId}
                and revoked_at is null
            ) as mine
        `)) as unknown as Rows<{ claimed: boolean; mine: boolean }>;
        const row = result.rows[0];
        if (row?.claimed) return "redeemed";
        if (row?.mine) return "already_yours";
        return "invalid";
      } catch (error) {
        // A concurrent redemption by the same user of another code hit the unique
        // redeemed_by_user_id: one invite per user.
        if (isUniqueViolation(error)) return "invalid";
        throw error;
      }
    },

    async revoke(codeHash) {
      const rows = await db
        .update(invites)
        .set({ revokedAt: new Date() })
        .where(and(eq(invites.codeHash, codeHash), isNull(invites.revokedAt)))
        .returning({ id: invites.id });
      return rows.length > 0;
    },

    async listInvites() {
      const rows = await db
        .select({
          codeHash: invites.codeHash,
          email: waitlist.email,
          revokedAt: invites.revokedAt,
          redeemedByUserId: invites.redeemedByUserId,
          createdAt: invites.createdAt,
        })
        .from(invites)
        .leftJoin(waitlist, eq(waitlist.id, invites.waitlistId))
        .orderBy(desc(invites.createdAt));
      return rows.map((row) => ({
        codeHash: row.codeHash,
        email: row.email,
        state: row.revokedAt
          ? "revoked"
          : row.redeemedByUserId
            ? "redeemed"
            : "open",
        createdAt: row.createdAt,
      }));
    },
  };
}
