import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import {
  waitlist,
  waitlistNotices,
  type WaitlistLocale,
} from "@/server/db/schema";
import type { Db } from "@/server/db/types";

/** Bookkeeping of one-off notices emailed to the waitlist (admin:send-notice). */
export type NoticeRepository = {
  /** Confirmed waitlist rows that have not received this notice, oldest first. */
  findConfirmedWithout(
    notice: string,
  ): Promise<{ id: string; email: string; locale: WaitlistLocale }[]>;
  /** How many rows already received this notice. */
  countSent(notice: string): Promise<number>;
  /** Records the notice for the row. False when it was already recorded. */
  claim(waitlistId: string, notice: string): Promise<boolean>;
  /** Removes the record again (the email failed). */
  release(waitlistId: string, notice: string): Promise<void>;
};

type Rows<T> = { rows: T[] };

export function createNoticeRepository(db: Db): NoticeRepository {
  return {
    async findConfirmedWithout(notice) {
      return db
        .select({
          id: waitlist.id,
          email: waitlist.email,
          locale: waitlist.locale,
        })
        .from(waitlist)
        .where(
          and(
            isNotNull(waitlist.confirmedAt),
            sql`not exists (select 1 from ${waitlistNotices} where ${waitlistNotices.waitlistId} = ${waitlist.id} and ${waitlistNotices.notice} = ${notice})`,
          ),
        )
        .orderBy(asc(waitlist.createdAt), asc(waitlist.email));
    },

    async countSent(notice) {
      const [row] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(waitlistNotices)
        .where(eq(waitlistNotices.notice, notice));
      return row?.count ?? 0;
    },

    async claim(waitlistId, notice) {
      const result = (await db.execute(sql`
        insert into waitlist_notices (waitlist_id, notice)
        values (${waitlistId}, ${notice})
        on conflict do nothing
        returning waitlist_id
      `)) as unknown as Rows<{ waitlist_id: string }>;
      return result.rows.length > 0;
    },

    async release(waitlistId, notice) {
      await db
        .delete(waitlistNotices)
        .where(
          and(
            eq(waitlistNotices.waitlistId, waitlistId),
            eq(waitlistNotices.notice, notice),
          ),
        );
    },
  };
}
