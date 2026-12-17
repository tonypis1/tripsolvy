import "server-only";
import { getDb } from "@/server/db/client";
import { photoStoreForDeletion } from "@/server/photos/runtime";
import type { AnonPurgeDeps } from "./purge";

/** Production wiring of the end-of-beta purge (DB, photo store, clock). */
export async function getAnonPurgeDeps(): Promise<AnonPurgeDeps> {
  return {
    db: await getDb(),
    photos: photoStoreForDeletion(),
    now: () => new Date(),
  };
}
