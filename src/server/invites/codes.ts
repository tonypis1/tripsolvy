import { createHash, randomBytes } from "node:crypto";

// Base32 without the look-alike characters 0, O, 1 and I (L stays: 1 is gone).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_BYTES = 16;
// 16 bytes = 128 bits, 5 bits per character: 26 characters.
const CODE_LENGTH = Math.ceil((CODE_BYTES * 8) / 5);
const CODE_PATTERN = new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`);

function base32(bytes: Uint8Array): string {
  let out = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += ALPHABET[(buffer >> bits) & 31];
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}

/** sha256 hex of a normalized code: the only form of a code that is stored. */
export function hashInviteCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

/** A new random invite code (16 random bytes, base32) and its hash. */
export function newInviteCode(): { code: string; codeHash: string } {
  const code = base32(randomBytes(CODE_BYTES));
  return { code, codeHash: hashInviteCode(code) };
}

/** Upper-cased, trimmed code when it has the code shape, otherwise null. */
export function normalizeInviteCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return CODE_PATTERN.test(code) ? code : null;
}
