export type FxNote =
  | { kind: "converted"; currency: string; rateDate: string }
  | { kind: "unknown"; currency: string };

/**
 * Reads `CheckResult.fxNote` (`fx:<CUR>:<YYYY-MM-DD>` or `fx_unknown:<CUR>`). The UI
 * words it in the user's language; anything unrecognised is ignored.
 */
export function parseFxNote(note: string | undefined): FxNote | null {
  if (!note) return null;
  const converted = /^fx:([A-Z]{3}):(\d{4}-\d{2}-\d{2})$/.exec(note);
  if (converted) {
    return {
      kind: "converted",
      currency: converted[1]!,
      rateDate: converted[2]!,
    };
  }
  const unknown = /^fx_unknown:([A-Za-z0-9]{1,8})$/.exec(note);
  if (unknown) return { kind: "unknown", currency: unknown[1]! };
  return null;
}
