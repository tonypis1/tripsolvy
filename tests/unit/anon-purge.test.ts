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
import { BETA } from "@/config/beta";
import { purgeAnonymousUse, type AnonPurgeDeps } from "@/server/anon/purge";
import {
  anonSessions,
  invites,
  photos,
  requests,
  sharedVerdicts,
  trips,
  users,
  type RequestStatus,
} from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const END = new Date("2027-01-31T22:59:59.000Z");
const HOUR = 3_600_000;
const AFTER = new Date(END.getTime() + 4 * HOUR);

const TABLES = {
  anonSessions,
  trips,
  requests,
  photos,
  sharedVerdicts,
  invites,
  users,
};

async function counts(db: Db) {
  const entries = await Promise.all(
    Object.entries(TABLES).map(
      async ([name, table]) => [name, await db.$count(table)] as const,
    ),
  );
  return Object.fromEntries(entries);
}

/** A first use: an invite, its session, a trip and one Check with photo and share. */
async function seedFirstUse(
  db: Db,
  name: string,
  options: {
    status?: RequestStatus;
    requestedAt?: Date;
    mergedInto?: string;
  } = {},
) {
  const { status = "completed", requestedAt = END, mergedInto } = options;
  const [invite] = await db
    .insert(invites)
    .values({ codeHash: name, redeemedByUserId: mergedInto })
    .returning();
  const [anon] = await db
    .insert(anonSessions)
    .values({
      inviteId: invite!.id,
      usedAt: requestedAt,
      mergedIntoUserId: mergedInto,
    })
    .returning();
  const anonId = anon!.id;
  // A merge moves trips and requests to the user; the share keeps its anonymous owner.
  const owner = mergedInto ? { userId: mergedInto } : { anonId };
  const [trip] = await db
    .insert(trips)
    .values({ ...owner, cityCode: "rome" })
    .returning();
  const [request] = await db
    .insert(requests)
    .values({
      ...owner,
      tripId: trip!.id,
      kind: "check",
      cityCode: "rome",
      inputSummary: {},
      status,
      grantSource: "anon",
      createdAt: requestedAt,
    })
    .returning();
  await db
    .insert(photos)
    .values({ requestId: request!.id, storageKey: `check/${name}.jpg` });
  await db.insert(sharedVerdicts).values({
    requestId: request!.id,
    anonId,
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
  return anonId;
}

describe("purgeAnonymousUse (PGlite)", () => {
  let db: Db;
  let deps: AnonPurgeDeps;
  let photoDelete: Mock<(keys: readonly string[]) => Promise<void>>;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${users}, ${invites} cascade`);
    photoDelete = vi.fn(async () => {});
    deps = {
      db,
      photos: { save: vi.fn(), delete: photoDelete },
      now: () => AFTER,
      betaEndsAt: END,
    };
  });

  it("deletes nothing before the end of the beta", async () => {
    await seedFirstUse(db, "ada");
    const before = await counts(db);
    deps.now = () => new Date(END.getTime() - 1);
    expect(await purgeAnonymousUse(deps)).toBe(0);
    expect(await counts(db)).toEqual(before);
    expect(photoDelete).not.toHaveBeenCalled();
  });

  it("deletes nothing while the beta has no end date", async () => {
    await seedFirstUse(db, "ada");
    expect(await purgeAnonymousUse({ ...deps, betaEndsAt: null })).toBe(0);
    expect(await db.$count(anonSessions)).toBe(1);
  });

  it("follows BETA.endsAt when no date is passed", async () => {
    await seedFirstUse(db, "ada");
    const configured = new Date(BETA.endsAt!).getTime();
    const at = (time: number) => ({
      db,
      photos: deps.photos,
      now: () => new Date(time),
    });
    expect(await purgeAnonymousUse(at(configured - 1))).toBe(0);
    expect(await purgeAnonymousUse(at(configured + 2 * HOUR))).toBe(1);
  });

  it("after the end deletes the sessions with their requests, trips, shares and photos", async () => {
    await seedFirstUse(db, "ada");
    await seedFirstUse(db, "bob", { status: "refunded" });
    // Opened the app and never asked anything.
    await db.insert(anonSessions).values({});

    expect(await purgeAnonymousUse(deps)).toBe(3);
    expect(await counts(db)).toEqual({
      anonSessions: 0,
      trips: 0,
      requests: 0,
      photos: 0,
      sharedVerdicts: 0,
      // The invite is not anonymous use: it stays with its waitlist entry.
      invites: 2,
      users: 0,
    });
    expect(photoDelete).toHaveBeenCalledOnce();
    expect([...photoDelete.mock.calls[0]![0]].sort()).toEqual([
      "check/ada.jpg",
      "check/bob.jpg",
    ]);
  });

  it("never touches a session merged into an account", async () => {
    const [user] = await db
      .insert(users)
      .values({ clerkUserId: "user_ada", locale: "it" })
      .returning();
    await seedFirstUse(db, "ada", { mergedInto: user!.id });
    const before = await counts(db);
    expect(await purgeAnonymousUse(deps)).toBe(0);
    expect(await counts(db)).toEqual(before);
    expect(photoDelete).not.toHaveBeenCalled();
  });

  it("is harmless when it runs again", async () => {
    await seedFirstUse(db, "ada");
    expect(await purgeAnonymousUse(deps)).toBe(1);
    expect(await purgeAnonymousUse(deps)).toBe(0);
    expect(photoDelete).toHaveBeenCalledOnce();
  });

  it("leaves a session with a request in flight for the next run", async () => {
    await seedFirstUse(db, "ada", {
      status: "reserved",
      requestedAt: new Date(AFTER.getTime() - 60_000),
    });
    const before = await counts(db);
    expect(await purgeAnonymousUse(deps)).toBe(0);
    expect(await counts(db)).toEqual(before);
    // The next day the same request can no longer be in flight, settled or not.
    deps.now = () => new Date(AFTER.getTime() + 24 * HOUR);
    expect(await purgeAnonymousUse(deps)).toBe(1);
    expect(await db.$count(requests)).toBe(0);
  });

  it("deletes the data even when the photo store fails, and logs it", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    photoDelete.mockRejectedValueOnce(new Error("blob down"));
    await seedFirstUse(db, "ada");
    expect(await purgeAnonymousUse(deps)).toBe(1);
    expect(await db.$count(anonSessions)).toBe(0);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("works when no photo store was ever connected", async () => {
    await seedFirstUse(db, "ada");
    expect(await purgeAnonymousUse({ ...deps, photos: null })).toBe(1);
  });
});
