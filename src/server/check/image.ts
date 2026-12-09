/** The only image types Check accepts. */
export type ImageMediaType = "image/jpeg" | "image/png" | "image/webp";

/**
 * Upload cap for one Check photo. The client resizes to ~1600 px JPEG (a few hundred KB);
 * Vercel refuses request bodies over 4.5 MB anyway, so 4 MB leaves room for the form.
 */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const startsWith = (bytes: Uint8Array, prefix: readonly number[], at = 0) =>
  bytes.length >= at + prefix.length &&
  prefix.every((value, i) => bytes[at + i] === value);

const JPEG = [0xff, 0xd8, 0xff] as const;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const RIFF = [0x52, 0x49, 0x46, 0x46] as const; // "RIFF"
const WEBP = [0x57, 0x45, 0x42, 0x50] as const; // "WEBP" at offset 8

/**
 * The image type from the file's magic bytes, or null. The file name and the declared
 * content type are never trusted: a PDF renamed to `.jpg` is refused here.
 */
export function sniffImage(bytes: Uint8Array): ImageMediaType | null {
  if (startsWith(bytes, JPEG)) return "image/jpeg";
  if (startsWith(bytes, PNG)) return "image/png";
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) {
    return "image/webp";
  }
  return null;
}
