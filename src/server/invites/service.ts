import { normalizeEmail } from "@/server/waitlist/normalize";
import { hashInviteCode, newInviteCode, normalizeInviteCode } from "./codes";
import type { InviteRepository, RedeemResult } from "./repository";

export type InviteDeps = {
  repo: InviteRepository;
  /** Absolute site origin used in invite links. */
  baseUrl: string;
  /** The `inviteIp` policy for this key: false means rate limited. */
  rateLimit: (key: string) => Promise<boolean>;
};

export type InviteClosedReason = "invalid" | "revoked" | "redeemed";

/** The GET of an invite link: validated, nothing claimed. */
export type CheckInviteResult =
  | { ok: true; holdsSession: boolean }
  | { ok: false; reason: InviteClosedReason | "rate_limited" };

/** The "Start" POST: the anonymous session id, or null (→ sign-up). */
export type StartInviteResult =
  | { ok: true; anonId: string | null }
  | { ok: false; reason: InviteClosedReason };

/**
 * One new invite per confirmed waitlist row among the emails (unconfirmed and unknown
 * addresses are skipped). Returns the links for the operator; nothing is emailed.
 */
export async function createInvites(
  waitlistEmails: string[],
  deps: Pick<InviteDeps, "repo" | "baseUrl">,
): Promise<{ email: string; link: string }[]> {
  const emails = [...new Set(waitlistEmails.map(normalizeEmail))].filter(
    Boolean,
  );
  const rows = await deps.repo.findConfirmedWaitlist(emails);
  const byEmail = new Map(rows.map((row) => [row.email, row]));
  const created: { email: string; link: string }[] = [];
  for (const email of emails) {
    const row = byEmail.get(email);
    if (!row) continue;
    const { code, codeHash } = newInviteCode();
    await deps.repo.insertInvite(codeHash, row.id);
    created.push({
      email,
      link: `${deps.baseUrl}/${row.locale}/invite/${code}`,
    });
  }
  return created;
}

export type InviteSessionOptions = {
  /**
   * Session id from the visitor's verified ts_anon cookie. When it is this invite's
   * live (unmerged) session, it counts as held (and is returned instead of claiming).
   */
  anonId?: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function findOpenInvite(
  code: string,
  repo: InviteRepository,
): Promise<
  { ok: true; id: string } | { ok: false; reason: InviteClosedReason }
> {
  const normalized = normalizeInviteCode(code);
  if (!normalized) return { ok: false, reason: "invalid" };
  const invite = await repo.findInvite(hashInviteCode(normalized));
  if (!invite) return { ok: false, reason: "invalid" };
  if (invite.revoked) return { ok: false, reason: "revoked" };
  if (invite.redeemed) return { ok: false, reason: "redeemed" };
  return { ok: true, id: invite.id };
}

/** Whether the code names an invite that can still be redeemed (read only). */
export async function isRedeemable(
  code: string,
  repo: InviteRepository,
): Promise<boolean> {
  return (await findOpenInvite(code, repo)).ok;
}

async function holds(
  anonId: string | null | undefined,
  inviteId: string,
  repo: InviteRepository,
): Promise<boolean> {
  return Boolean(
    anonId &&
    UUID.test(anonId) &&
    (await repo.isLiveAnonSession(anonId, inviteId)),
  );
}

/**
 * The GET of an invite link (ruling R16): rate limited per IP hash (fail-closed), then
 * validated. It never writes anything, because email scanners and link prefetchers
 * follow GET links: claiming the code's single anonymous session here would hand the
 * first use to a robot. `holdsSession` tells whether this device already holds the
 * code's live anonymous session (it can go straight to the app).
 */
export async function checkInvite(
  code: string,
  ipHash: string,
  deps: Pick<InviteDeps, "repo" | "rateLimit">,
  options: InviteSessionOptions = {},
): Promise<CheckInviteResult> {
  if (!(await deps.rateLimit(ipHash))) {
    return { ok: false, reason: "rate_limited" };
  }
  const invite = await findOpenInvite(code, deps.repo);
  if (!invite.ok) return invite;
  return {
    ok: true,
    holdsSession: await holds(options.anonId, invite.id, deps.repo),
  };
}

/**
 * The "Start" POST for a code from the signed ts_invite cookie (only minted after a
 * rate-limited GET, so no second limit here). The device that holds the code's live
 * session gets it back; otherwise the first start claims the code's single anonymous
 * session, and any later device gets `anonId: null` (→ sign-up). Signed-in visitors
 * never reach this: the caller sends them to the app gate.
 */
export async function startInvite(
  code: string,
  deps: Pick<InviteDeps, "repo">,
  options: InviteSessionOptions = {},
): Promise<StartInviteResult> {
  const invite = await findOpenInvite(code, deps.repo);
  if (!invite.ok) return invite;
  if (await holds(options.anonId, invite.id, deps.repo)) {
    return { ok: true, anonId: options.anonId! };
  }
  return { ok: true, anonId: await deps.repo.claimAnonSession(invite.id) };
}

/** Redeems the code for the user and merges the code's anonymous session into them. */
export async function redeemInvite(
  userId: string,
  code: string,
  deps: Pick<InviteDeps, "repo">,
): Promise<RedeemResult> {
  const normalized = normalizeInviteCode(code);
  if (!normalized) return "invalid";
  return deps.repo.redeem(userId, hashInviteCode(normalized));
}

/** Revokes an invite by its hash. True when it existed and was not revoked yet. */
export async function revokeInvite(
  codeHash: string,
  deps: Pick<InviteDeps, "repo">,
): Promise<boolean> {
  return deps.repo.revoke(codeHash);
}
