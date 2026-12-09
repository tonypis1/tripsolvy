import { afterEach, describe, expect, it, vi } from "vitest";
import { fitWithin, resizeImage } from "@/lib/resize-image";

describe("fitWithin", () => {
  it("scales the long edge down to the limit and keeps the ratio", () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it("never enlarges a small image", () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it("never returns a zero edge", () => {
    expect(fitWithin(10_000, 1, 1600)).toEqual({ width: 1600, height: 1 });
  });
});

describe("resizeImage", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubBrowser(source: { width: number; height: number }) {
    const calls: {
      bitmapOptions?: unknown;
      canvas?: { width: number; height: number };
      draw?: unknown[];
      ops: string[];
      mime?: string;
      quality?: number;
    } = { ops: [] };
    const bitmap = { ...source, close: vi.fn() };
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async (_file: unknown, options: unknown) => {
        calls.bitmapOptions = options;
        return bitmap;
      }),
    );
    vi.stubGlobal("document", {
      createElement: () => {
        const canvas = {
          width: 0,
          height: 0,
          getContext: () => ({
            set fillStyle(value: string) {
              calls.ops.push(`fillStyle=${value}`);
            },
            fillRect: (...args: unknown[]) => {
              calls.ops.push(`fillRect(${args.join(",")})`);
            },
            drawImage: (...args: unknown[]) => {
              calls.draw = args;
              calls.ops.push("drawImage");
            },
          }),
          toBlob: (
            done: (blob: Blob | null) => void,
            mime: string,
            quality: number,
          ) => {
            calls.canvas = { width: canvas.width, height: canvas.height };
            calls.mime = mime;
            calls.quality = quality;
            done(new Blob(["jpeg"], { type: mime }));
          },
        };
        return canvas;
      },
    });
    return { calls, bitmap };
  }

  it("outputs a JPEG whose long edge is at most 1600 px, honouring EXIF orientation", async () => {
    const { calls, bitmap } = stubBrowser({ width: 4032, height: 3024 });
    const blob = await resizeImage(new File(["x"], "menu.heic"));
    expect(blob.type).toBe("image/jpeg");
    expect(calls.bitmapOptions).toEqual({ imageOrientation: "from-image" });
    expect(calls.canvas).toEqual({ width: 1600, height: 1200 });
    expect(
      Math.max(calls.canvas!.width, calls.canvas!.height),
    ).toBeLessThanOrEqual(1600);
    expect(calls.mime).toBe("image/jpeg");
    expect(calls.quality).toBe(0.8);
    expect(calls.draw).toEqual([bitmap, 0, 0, 1600, 1200]);
    expect(bitmap.close).toHaveBeenCalled();
  });

  it("paints the canvas white before drawing, so transparency does not turn black in the JPEG", async () => {
    const { calls } = stubBrowser({ width: 800, height: 600 });
    await resizeImage(new File(["x"], "logo.png"));
    expect(calls.ops).toEqual([
      "fillStyle=#ffffff",
      "fillRect(0,0,800,600)",
      "drawImage",
    ]);
  });

  it("honours a custom edge and quality", async () => {
    const { calls } = stubBrowser({ width: 1000, height: 2000 });
    await resizeImage(new File(["x"], "a.jpg"), 500, 0.5);
    expect(calls.canvas).toEqual({ width: 250, height: 500 });
    expect(calls.quality).toBe(0.5);
  });

  it("rejects when the browser cannot encode the image", async () => {
    stubBrowser({ width: 10, height: 10 });
    vi.stubGlobal("document", {
      createElement: () => ({
        getContext: () => ({ fillRect: () => {}, drawImage: () => {} }),
        toBlob: (done: (blob: Blob | null) => void) => done(null),
      }),
    });
    await expect(resizeImage(new File(["x"], "a.jpg"))).rejects.toThrow();
  });
});
