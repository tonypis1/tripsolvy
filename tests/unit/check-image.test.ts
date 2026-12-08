import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, sniffImage } from "@/server/check/image";

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new TextEncoder().encode(text);

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

describe("sniffImage (magic bytes)", () => {
  it("recognises JPEG, PNG and WebP", () => {
    expect(sniffImage(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))).toBe(
      "image/jpeg",
    );
    expect(
      sniffImage(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0)),
    ).toBe("image/png");
    expect(
      sniffImage(
        concat(ascii("RIFF"), bytes(0x24, 0, 0, 0), ascii("WEBPVP8 ")),
      ),
    ).toBe("image/webp");
  });

  it("refuses a PDF whatever its file name says", () => {
    expect(sniffImage(ascii("%PDF-1.7\n%âãÏÓ\n1 0 obj"))).toBeNull();
  });

  it("refuses GIF, a RIFF that is not WebP, short and empty input", () => {
    expect(sniffImage(ascii("GIF89a......"))).toBeNull();
    expect(
      sniffImage(
        concat(ascii("RIFF"), bytes(0x24, 0, 0, 0), ascii("WAVEfmt ")),
      ),
    ).toBeNull();
    expect(sniffImage(bytes(0xff, 0xd8))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });

  it("caps uploads at 4 MB", () => {
    expect(MAX_IMAGE_BYTES).toBe(4 * 1024 * 1024);
  });
});
