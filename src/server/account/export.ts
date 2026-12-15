import { and, eq, isNull } from "drizzle-orm";
import {
  entitlements,
  purchases,
  requests,
  sharedVerdicts,
  trips,
  users,
} from "@/server/db/schema";
import type { Db } from "@/server/db/types";

/**
 * The account's data as a JSON download (Task 21, GDPR access and portability): the
 * account, trips, requests with their results, entitlements, test purchases and shared
 * verdicts. Only this user's rows, and only fields that describe the user: no internal
 * cost, token, model or Stripe identifier fields, no IP hash. Precise coordinates are
 * never stored, so they cannot be exported.
 */
export async function exportAccount(userId: string, db: Db) {
  const [account] = await db
    .select({
      locale: users.locale,
      passReminders: users.passReminders,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)));
  if (!account) return null;

  const [tripRows, requestRows, entitlementRows, purchaseRows, shareRows] =
    await Promise.all([
      db
        .select({
          id: trips.id,
          city: trips.cityCode,
          startedAt: trips.startedAt,
          lastRequestAt: trips.lastRequestAt,
          nowDefaults: trips.nowDefaults,
        })
        .from(trips)
        .where(eq(trips.userId, userId)),
      db
        .select({
          id: requests.id,
          tripId: requests.tripId,
          kind: requests.kind,
          city: requests.cityCode,
          input: requests.inputSummary,
          result: requests.result,
          status: requests.status,
          paidWith: requests.grantSource,
          feedback: requests.feedback,
          wentAt: requests.goAt,
          createdAt: requests.createdAt,
        })
        .from(requests)
        .where(eq(requests.userId, userId)),
      db
        .select({
          kind: entitlements.kind,
          nowCredits: entitlements.creditsNow,
          checkCredits: entitlements.creditsCheck,
          requestsUsed: entitlements.requestsUsed,
          city: entitlements.cityCode,
          startsAt: entitlements.startsAt,
          activatedAt: entitlements.activatedAt,
          expiresAt: entitlements.expiresAt,
          revokedAt: entitlements.revokedAt,
          testMode: entitlements.livemode,
        })
        .from(entitlements)
        .where(eq(entitlements.userId, userId)),
      db
        .select({
          product: purchases.product,
          amountEur: purchases.amountEur,
          status: purchases.status,
          testMode: purchases.livemode,
          withdrawalWaiverAcceptedAt: purchases.waiverAcceptedAt,
          createdAt: purchases.createdAt,
        })
        .from(purchases)
        .where(eq(purchases.userId, userId)),
      db
        .select({
          id: sharedVerdicts.id,
          requestId: sharedVerdicts.requestId,
          verdict: sharedVerdicts.payload,
          createdAt: sharedVerdicts.createdAt,
          stoppedAt: sharedVerdicts.deletedAt,
        })
        .from(sharedVerdicts)
        .where(eq(sharedVerdicts.userId, userId)),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    account,
    trips: tripRows,
    requests: requestRows,
    // `testMode` is stored as Stripe's livemode flag: invert it for the reader.
    entitlements: entitlementRows.map((row) => ({
      ...row,
      testMode: row.testMode === null ? null : !row.testMode,
    })),
    purchases: purchaseRows.map((row) => ({ ...row, testMode: !row.testMode })),
    sharedVerdicts: shareRows,
  };
}

export type AccountExport = NonNullable<
  Awaited<ReturnType<typeof exportAccount>>
>;
