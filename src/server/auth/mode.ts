import type { ServerEnv } from "@/env/schema";

/** Local and e2e only: this cookie acts as a signed-in Clerk user id. */
export const STUB_USER_COOKIE = "ts_test_user";

// Same shape the stub sign-in form accepts; any other cookie value is ignored.
export const STUB_USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Which auth stack is live. "off" while the app switch is false: the landing site then
 * never touches Clerk, so previews without Clerk keys keep working.
 */
export function activeAuthMode(
  env: Pick<ServerEnv, "BETA_APP_ENABLED" | "AUTH_MODE">,
): "off" | "clerk" | "stub" {
  return env.BETA_APP_ENABLED === "true" ? env.AUTH_MODE : "off";
}
