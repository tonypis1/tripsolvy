import "server-only";
import { cookies } from "next/headers";
import { STUB_USER_COOKIE, STUB_USER_ID_PATTERN } from "./mode";

/** The stub session: a test user id from the cookie, or null. */
export async function getStubUserId(): Promise<string | null> {
  const value = (await cookies()).get(STUB_USER_COOKIE)?.value;
  return value && STUB_USER_ID_PATTERN.test(value) ? value : null;
}
