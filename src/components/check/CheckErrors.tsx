import { useTranslations } from "next-intl";

/** Errors the route answers plus the ones the browser raises before or after it. */
export const CHECK_ERROR_KEYS = [
  "noPhoto",
  "noCity",
  "unsupported",
  "unreadable",
  "bad_image",
  "too_large",
  "bad_request",
  "ai_failed",
  "rate_limited",
  "fair_use",
  "budget_free_paused",
  "budget_all_paused",
  "unauthenticated",
  "closed",
  "server_error",
  "network",
  "prepare",
] as const;

export type CheckErrorKey = (typeof CHECK_ERROR_KEYS)[number];

/** An error code from the route as a key we have words for (anything else is a server error). */
export function toErrorKey(code: unknown): CheckErrorKey {
  return (CHECK_ERROR_KEYS as readonly unknown[]).includes(code)
    ? (code as CheckErrorKey)
    : "server_error";
}

/** The explanation of a failed Check, announced to screen readers as it appears. */
export function CheckErrors({
  error,
  id,
}: {
  error: CheckErrorKey;
  id?: string;
}) {
  const t = useTranslations("Check.errors");
  return (
    <p
      id={id}
      role="alert"
      className="border-danger rounded-xl border-2 p-4 font-semibold"
    >
      {t(error)}
    </p>
  );
}
