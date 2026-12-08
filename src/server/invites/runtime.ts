import "server-only";
import { serverEnv } from "@/env/server";
import { getSiteUrl } from "@/lib/site-url";
import { getDb } from "@/server/db/client";
import { hashIp, resolveHashSecret } from "@/server/ip-hash";
import { createRateLimiters } from "@/server/rate-limit";
import { createInviteRepository } from "./repository";
import type { InviteDeps } from "./service";

// Built once per server instance, like the waitlist limiter (see waitlist/runtime.ts).
let limiters: ReturnType<typeof createRateLimiters> | undefined;

/** Production wiring of the invite service (DB, `inviteIp` limiter, site origin). */
export async function getInviteDeps(): Promise<InviteDeps> {
  limiters ??= createRateLimiters(serverEnv);
  const limit = limiters;
  return {
    repo: createInviteRepository(await getDb()),
    baseUrl: getSiteUrl(),
    rateLimit: (ipHash) => limit("inviteIp", ipHash),
  };
}

/** HMAC of the client IP (or of "unknown" when no proxy header is present). */
export function hashInviteIp(ip: string | null): string {
  return hashIp(ip ?? "unknown", resolveHashSecret(serverEnv));
}
