import type { Locale } from "@/i18n/routing";

/** Who uses the open app: an app user, or the invite's anonymous first use. */
export type Actor =
  | { kind: "user"; userId: string; locale: Locale; inviteRedeemed: boolean }
  | { kind: "anon"; anonId: string };

/**
 * A signed-in visitor with no app user yet: a Clerk account alone stores nothing. The
 * app user is created when an invite is redeemed (resolveAppAccess), so a deleted
 * account whose sign-in token is still valid for a moment is not recreated.
 */
export type SignedInVisitor = {
  kind: "signed-in";
  clerkUserId: string;
  locale: Locale;
};

/** What a request's session resolves to (see resolveActor). */
export type SessionActor = Actor | SignedInVisitor;
