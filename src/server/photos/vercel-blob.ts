import "server-only";
import { del, put } from "@vercel/blob";
import type { ImageMediaType } from "@/server/check/image";
import { PHOTO_RETENTION_DAYS, type PhotoStore } from "./store";

/**
 * Opted-in photos in a PRIVATE Vercel Blob store (reads need a token; no public URL).
 * The founder creates the store in an EU region (fra1) and connects it to the project:
 * Vercel then injects BLOB_STORE_ID and authenticates with OIDC; BLOB_READ_WRITE_TOKEN is
 * the fallback. Blobs expire after PHOTO_RETENTION_DAYS (store-side TTL).
 * https://vercel.com/docs/vercel-blob
 */
export class VercelBlobPhotoStore implements PhotoStore {
  constructor(
    private readonly options: { storeId?: string; token?: string } = {},
  ) {}

  async save(input: {
    key: string;
    bytes: Uint8Array;
    mediaType: ImageMediaType;
  }) {
    const result = await put(input.key, Buffer.from(input.bytes), {
      access: "private",
      contentType: input.mediaType,
      addRandomSuffix: true,
      ttlDays: PHOTO_RETENTION_DAYS,
      storeId: this.options.storeId,
      token: this.options.token,
    });
    return { storageKey: result.pathname };
  }

  async delete(storageKeys: readonly string[]) {
    if (storageKeys.length === 0) return;
    // `del` accepts pathnames, which is what `save` stores.
    await del([...storageKeys], {
      storeId: this.options.storeId,
      token: this.options.token,
    });
  }
}
