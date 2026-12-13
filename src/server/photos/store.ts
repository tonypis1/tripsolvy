import type { ImageMediaType } from "@/server/check/image";

/**
 * Where opted-in Check photos go. Called only when the user ticked the per-photo opt-in
 * AND the opt-in is enabled (`PHOTO_OPT_IN_ENABLED`); otherwise the service has no store
 * (null) and the photo buffer is never written anywhere.
 */
export interface PhotoStore {
  /** Stores the bytes under `key` and returns the key to keep in `photos.storage_key`. */
  save(input: {
    key: string;
    bytes: Uint8Array;
    mediaType: ImageMediaType;
  }): Promise<{ storageKey: string }>;
  /** Deletes stored photos by their `photos.storage_key` (history deletion). */
  delete(storageKeys: readonly string[]): Promise<void>;
}

/** Days an opted-in photo is kept before the store deletes it on its own. */
export const PHOTO_RETENTION_DAYS = 30;

const EXT: Record<ImageMediaType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** `check/<requestId>.<ext>`: no user id, name or date in the path. */
export function photoKey(requestId: string, mediaType: ImageMediaType): string {
  return `check/${requestId}.${EXT[mediaType]}`;
}
