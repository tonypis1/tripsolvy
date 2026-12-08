import type { Locale } from "@/i18n/routing";

export type Actor =
  | { kind: "user"; userId: string; locale: Locale; inviteRedeemed: boolean }
  | { kind: "anon"; anonId: string };
