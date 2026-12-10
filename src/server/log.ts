// Scrubbed error logging. Error messages can echo emails, tokens, URLs or query
// parameters, so only the error name and a short machine code (a SQLSTATE or a
// Node error code, from the error or its cause) are ever written.

const CODE = /^[A-Z0-9_]{2,32}$/;

function codeOf(error: unknown): string | undefined {
  for (let current = error, depth = 0; current && depth < 5; depth += 1) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && CODE.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** `TypeError` or `Error (57P01)`: safe to log. */
export function describeError(error: unknown): string {
  const name =
    error instanceof Error && /^[A-Za-z]{1,40}$/.test(error.name)
      ? error.name
      : "UnknownError";
  const code = codeOf(error);
  return code ? `${name} (${code})` : name;
}

/** Logs `[scope] what: ErrorName (CODE)` and nothing else from the error. */
export function logError(scope: string, what: string, error: unknown): void {
  console.error(`[${scope}] ${what}: ${describeError(error)}`);
}

/** Like `logError`, as a warning: something failed and a fallback took over. */
export function logWarn(scope: string, what: string, error: unknown): void {
  console.warn(`[${scope}] ${what}: ${describeError(error)}`);
}

/** Logs `[scope] message`. Callers pass only fixed text and counts, never user data. */
export function logInfo(scope: string, message: string): void {
  console.info(`[${scope}] ${message}`);
}
