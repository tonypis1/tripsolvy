import "server-only";
import { serverEnv } from "@/env/server";
import type { PhotoStore } from "./store";
import { VercelBlobPhotoStore } from "./vercel-blob";

/**
 * The photo store for deletions (history, share, account): present whenever a Blob store
 * is connected, even after the opt-in was switched off, so photos saved earlier can
 * still be deleted. Null when no store was ever connected (nothing can be stored).
 */
export function photoStoreForDeletion(): PhotoStore | null {
  if (!serverEnv.BLOB_STORE_ID && !serverEnv.BLOB_READ_WRITE_TOKEN) return null;
  return new VercelBlobPhotoStore({
    storeId: serverEnv.BLOB_STORE_ID,
    token: serverEnv.BLOB_READ_WRITE_TOKEN,
  });
}
