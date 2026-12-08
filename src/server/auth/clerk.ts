import "server-only";

/**
 * The Clerk session: the signed-in user id, or null.
 * `auth()` is async and returns `userId`:
 * https://clerk.com/docs/reference/nextjs/app-router/auth
 * Imported lazily so stub mode (local, tests) never loads the Clerk SDK.
 */
export async function getClerkUserId(): Promise<string | null> {
  const { auth } = await import("@clerk/nextjs/server");
  const { userId } = await auth();
  return userId ?? null;
}
