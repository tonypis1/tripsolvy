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

export type OpenInviteResult =
  | { ok: true; anonId: string | null }
  | { ok: false; reason: "invalid" | "revoked" | "redeemed" | "rate_limited" };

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

/**
 * Opens an invite link: rate limited per IP hash, then the first open of a valid code
 * gets the code's single anonymous session. Later opens (another device) get
 * `anonId: null` and go to sign-up.
 */
export async function openInvite(
  code: string,
  ipHash: string,
  deps: Pick<InviteDeps, "repo" | "rateLimit">,
): Promise<OpenInviteResult> {
  if (!(await deps.rateLimit(ipHash))) {
    return { ok: false, reason: "rate_limited" };
  }
  const normalized = normalizeInviteCode(code);
  if (!normalized) return { ok: false, reason: "invalid" };
  const invite = await deps.repo.findInvite(hashInviteCode(normalized));
  if (!invite) return { ok: false, reason: "invalid" };
  if (invite.revoked) return { ok: false, reason: "revoked" };
  if (invite.redeemed) return { ok: false, reason: "redeemed" };
  return {
    ok: true,
    anonId: await deps.repo.claimAnonSession(invite.id, ipHash),
  };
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
