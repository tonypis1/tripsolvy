import { sql } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from "vitest";
import { deleteAccount, type AccountDeps } from "@/server/account/delete";
import { exportAccount } from "@/server/account/export";
import {
  anonSessions,
  entitlements,
  invites,
  photos,
  purchases,
  requests,
  sharedVerdicts,
  trips,
  users,
} from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

type Rows<T> = { rows: T[] };

/** Every (table, column) whose name says it points at a user. */
async function userColumns(db: Db) {
  const result = (await db.execute(sql`
    select table_name as "table", column_name as "column"
    from information_schema.columns
    where table_schema = 'public' and data_type = 'uuid'
      and (column_name like '%user_id' or column_name = 'merged_into_user_id')
  `)) as unknown as Rows<{ table: string; column: string }>;
  return result.rows;
}

async function seedUser(db: Db, clerkUserId: string, code: string) {
  const [user] = await db
    .insert(users)
    .values({ clerkUserId, locale: "it" })
    .returning();
  const userId = user!.id;
  const [invite] = await db
    .insert(invites)
    .values({
      codeHash: code,
      redeemedByUserId: userId,
      redeemedAt: new Date(),
    })
    .returning();
  const [anon] = await db
    .insert(anonSessions)
    .values({ inviteId: invite!.id, mergedIntoUserId: userId })
    .returning();
  const [trip] = await db
    .insert(trips)
    .values({ userId, cityCode: "rome" })
    .returning();
  const [anonTrip] = await db
    .insert(trips)
    .values({ anonId: anon!.id, cityCode: "rome" })
    .returning();
  const [pass] = await db
    .insert(entitlements)
    .values({
      userId,
      kind: "trip_pass",
      startsAt: new Date("2026-12-01T00:00:00Z"),
      activatedAt: new Date(),
      expiresAt: new Date(Date.now() + 3_600_000 * 48),
      livemode: false,
      stripeRef: "pi_x",
      reminderEmailId: `em_${clerkUserId}`,
    })
    .returning();
  const [request] = await db
    .insert(requests)
    .values({
      userId,
      tripId: trip!.id,
      kind: "check",
      cityCode: "rome",
      inputSummary: { kind: "menu" },
      result: { verdict: "red" },
      status: "completed",
      grantSource: "trip_pass",
      entitlementId: pass!.id,
      aiCostEur: "0.00123",
      tokensIn: 100,
    })
    .returning();
  await db.insert(requests).values({
    userId,
    tripId: trip!.id,
    kind: "now",
    cityCode: "rome",
    inputSummary: {},
    status: "reserved",
    grantSource: "free",
  });
  await db.insert(requests).values({
    anonId: anon!.id,
    tripId: anonTrip!.id,
    kind: "now",
    cityCode: "rome",
    inputSummary: {},
    status: "completed",
    grantSource: "anon",
  });
  await db
    .insert(photos)
    .values({ requestId: request!.id, storageKey: `check/${clerkUserId}.jpg` });
  await db.insert(sharedVerdicts).values({
    requestId: request!.id,
    userId,
    payload: {
      verdict: "red",
      confidence: "high",
      city: "rome",
      items: [],
      hiddenCosts: [],
      instead: "",
      scams: [],
      locale: "it",
    },
  });
  await db.insert(purchases).values({
    userId,
    slot: 1,
    stripeSessionId: `cs_${clerkUserId}`,
    product: "trip_pass",
    amountEur: "4.99",
    status: "paid",
  });
  return { userId, inviteId: invite!.id, anonId: anon!.id };
}

describe("account deletion and export (PGlite)", () => {
  let db: Db;
  let deps: AccountDeps;
  let photoDelete: Mock<(keys: readonly string[]) => Promise<void>>;
  let cancelScheduled: Mock<(id: string) => Promise<void>>;
  let deleteIdentity: Mock<(clerkUserId: string) => Promise<void>>;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${users}, ${invites} cascade`);
    photoDelete = vi.fn(async () => {});
    cancelScheduled = vi.fn(async () => {});
    deleteIdentity = vi.fn(async () => {});
    deps = {
      db,
      photos: { save: vi.fn(), delete: photoDelete },
      cancelScheduled,
      deleteIdentity,
    };
  });

  it("leaves no row in any table that references the user, and keeps everyone else's", async () => {
    const ada = await seedUser(db, "user_ada", "hash_ada");
    const bob = await seedUser(db, "user_bob", "hash_bob");

    expect(await deleteAccount(ada.userId, deps)).toEqual({ deleted: true });

    for (const { table, column } of await userColumns(db)) {
      const result = (await db.execute(
        sql`select count(*)::int as n from ${sql.identifier(table)}
            where ${sql.identifier(column)} = ${ada.userId}::uuid`,
      )) as unknown as Rows<{ n: number }>;
      expect(result.rows[0]!.n, `${table}.${column}`).toBe(0);
    }
    const left = (await db.execute(sql`
      select
        (select count(*)::int from users where id = ${ada.userId}::uuid) as users,
        (select count(*)::int from invites where id = ${ada.inviteId}::uuid) as invites,
        (select count(*)::int from anon_sessions where id = ${ada.anonId}::uuid) as anon,
        (select count(*)::int from trips where anon_id = ${ada.anonId}::uuid) as anon_trips,
        (select count(*)::int from requests where anon_id = ${ada.anonId}::uuid) as anon_requests,
        (select count(*)::int from photos) as photos,
        (select count(*)::int from shared_verdicts) as shares,
        (select count(*)::int from purchases) as purchases
    `)) as unknown as Rows<Record<string, number>>;
    expect(left.rows[0]).toEqual({
      users: 0,
      invites: 0,
      anon: 0,
      anon_trips: 0,
      anon_requests: 0,
      photos: 1,
      shares: 1,
      purchases: 1,
    });
    // Bob is untouched.
    const bobRows = (await db.execute(
      sql`select count(*)::int as n from requests where user_id = ${bob.userId}::uuid`,
    )) as unknown as Rows<{ n: number }>;
    expect(bobRows.rows[0]!.n).toBe(2);

    expect(photoDelete).toHaveBeenCalledWith(["check/user_ada.jpg"]);
    expect(cancelScheduled).toHaveBeenCalledWith("em_user_ada");
    expect(deleteIdentity).toHaveBeenCalledWith("user_ada");
  });

  it("is idempotent: a second delete finds nothing and does not fail", async () => {
    const ada = await seedUser(db, "user_ada", "hash_ada");
    await deleteAccount(ada.userId, deps);
    expect(await deleteAccount(ada.userId, deps)).toEqual({ deleted: false });
    expect(deleteIdentity).toHaveBeenCalledTimes(1);
  });

  it("still deletes the rows when the photo store or the email cancel fails", async () => {
    const ada = await seedUser(db, "user_ada", "hash_ada");
    photoDelete.mockRejectedValueOnce(new Error("blob down"));
    cancelScheduled.mockRejectedValueOnce(new Error("resend down"));
    expect(await deleteAccount(ada.userId, deps)).toEqual({ deleted: true });
    const result = (await db.execute(
      sql`select count(*)::int as n from users`,
    )) as unknown as Rows<{ n: number }>;
    expect(result.rows[0]!.n).toBe(0);
  });

  it("exports the account's own data with no internal cost or IP fields", async () => {
    const ada = await seedUser(db, "user_ada", "hash_ada");
    await seedUser(db, "user_bob", "hash_bob");
    const data = await exportAccount(ada.userId, db);
    expect(data).not.toBeNull();
    const json = JSON.stringify(data);
    for (const forbidden of [
      "aiCostEur",
      "ai_cost_eur",
      "placesCostEur",
      "tokensIn",
      "ipHash",
      "ip_hash",
      "user_bob",
      "cs_user_bob",
    ]) {
      expect(json).not.toContain(forbidden);
    }
    expect(data!.account.locale).toBe("it");
    expect(data!.trips).toHaveLength(1);
    expect(data!.requests.map((r) => r.kind).sort()).toEqual(["check", "now"]);
    expect(data!.requests.find((r) => r.kind === "check")!.result).toEqual({
      verdict: "red",
    });
    expect(data!.entitlements).toHaveLength(1);
    expect(data!.purchases[0]).toMatchObject({
      product: "trip_pass",
      status: "paid",
    });
    expect(data!.sharedVerdicts).toHaveLength(1);
  });

  it("exports nothing for an unknown user", async () => {
    expect(
      await exportAccount("00000000-0000-4000-8000-000000000000", db),
    ).toBeNull();
  });
});
