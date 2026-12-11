import type { ImageMediaType } from "@/server/check/image";
import type { PhotoStore } from "./store";

/** In-memory store for tests: records every save and delete. */
export class MemoryPhotoStore implements PhotoStore {
  readonly saved: {
    key: string;
    bytes: Uint8Array;
    mediaType: ImageMediaType;
  }[] = [];

  save(input: { key: string; bytes: Uint8Array; mediaType: ImageMediaType }) {
    this.saved.push({ ...input, bytes: new Uint8Array(input.bytes) });
    return Promise.resolve({ storageKey: input.key });
  }

  readonly deleted: string[] = [];

  delete(storageKeys: readonly string[]) {
    this.deleted.push(...storageKeys);
    return Promise.resolve();
  }
}
