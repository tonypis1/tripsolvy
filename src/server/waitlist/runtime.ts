import "server-only";
import { after } from "next/server";
import { serverEnv } from "@/env/server";
import { getSiteUrl } from "@/lib/site-url";
import { getDb } from "@/server/db/client";
import { createMailer } from "@/server/email/mailer";
import { hashIp, hmacHex, resolveHashSecret } from "@/server/ip-hash";
import { createRateLimiter, type RateLimiter } from "@/server/rate-limit";
import { deferMailer } from "./deferred-mailer";
import { createWaitlistRepository } from "./repository";
import type { Deps } from "./types";

// Built once per server instance: the in-memory fallback limiter and Upstash's
// ephemeral cache only work when the limiter outlives a single request.
let rateLimit: RateLimiter | undefined;

/** Production wiring of the waitlist service (DB, deferred mailer, limiter, clock). */
export async function getWaitlistDeps(): Promise<Deps> {
  const secret = resolveHashSecret(serverEnv);
  rateLimit ??= createRateLimiter(serverEnv);
  return {
    repo: createWaitlistRepository(await getDb()),
    mailer: deferMailer(createMailer(serverEnv), (task) => after(task)),
    now: () => new Date(),
    rateLimit,
    emailKey: (email) => hmacHex(email, secret),
    baseUrl: getSiteUrl(),
  };
}

/** What the purge cron needs: storage and the clock (no mailer, limiter or secret). */
export async function getPurgeDeps(): Promise<Pick<Deps, "repo" | "now">> {
  return {
    repo: createWaitlistRepository(await getDb()),
    now: () => new Date(),
  };
}

/** HMAC of the client IP with the server secret; the raw IP goes no further. */
export function hashClientIp(ip: string): string {
  return hashIp(ip, resolveHashSecret(serverEnv));
}
