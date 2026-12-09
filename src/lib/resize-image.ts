/** The size that fits `width` × `height` inside `maxEdge` on its long edge (never larger). */
export function fitWithin(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Shrinks a photo in the browser before upload: a JPEG whose long edge is at most
 * `maxEdge` px. The bitmap is decoded with its EXIF orientation applied, so the
 * upright picture is drawn and re-encoding drops the metadata (location included).
 * Rejects when the browser cannot decode or encode the file.
 */
export async function resizeImage(
  file: File,
  maxEdge = 1600,
  quality = 0.8,
): Promise<Blob> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxEdge);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("resizeImage: no 2d context");
    // JPEG has no alpha: transparent pixels (PNG, WebP) would encode as black.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("resizeImage: encode failed")),
        "image/jpeg",
        quality,
      );
    });
  } finally {
    bitmap.close();
  }
}
