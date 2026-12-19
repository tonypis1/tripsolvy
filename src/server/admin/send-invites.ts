import { parseArgs } from "node:util";
import type { EmailLocale } from "@/server/email/mailer";
import { newInviteCode } from "@/server/invites/codes";
import type { InviteRepository } from "@/server/invites/repository";
import { describeError } from "@/server/log";
import { normalizeEmail } from "@/server/waitlist/normalize";

/**
 * The beta invite sender (Task 25), behind `pnpm admin:send-invites`.
 *
 * Who gets an email: each confirmed waitlist address in the list that holds no invite
 * yet (in any state: open, redeemed or revoked, including links made by hand with
 * `admin:invites create`). So a second run with the same list emails nobody twice, and
 * `--confirm` always states how many people THIS run will email.
 *
 * Order per person: the invite row first (only its hash), then the email. When an email
 * fails, its invite is removed again (nobody has its code), the run stops, and the same
 * command can simply be run again: it continues with the people left.
 *
 * A dry run reads the database and prints the list; it creates no code (a code shown
 * but not stored would be a dead link) and builds no mailer.
 */

export type SendInvitesOptions = {
  emails: string[];
  dryRun: boolean;
  /** The number of recipients, as typed by the operator. */
  confirm: string | undefined;
};

export type InviteMailer = {
  sendInvite(args: {
    to: string;
    locale: EmailLocale;
    inviteUrl: string;
  }): Promise<void>;
};

export type SendInvitesDeps = {
  repo: Pick<
    InviteRepository,
    | "findConfirmedWaitlist"
    | "findInvitedWaitlistIds"
    | "insertInviteIfNone"
    | "deleteUnusedInvite"
  >;
  /** Site origin for the links, without a trailing slash. */
  baseUrl: string;
  /** EMAIL_TRANSPORT: `log` writes to .tmp/emails.jsonl (local rehearsal). */
  transport: "resend" | "log";
  /** Built only for a real send. */
  getMailer: () => Promise<InviteMailer>;
  out: (line: string) => void;
  pause: (ms: number) => Promise<void>;
};

/** Gap between two emails: keeps the run under Resend's default 2 requests a second. */
export const SEND_GAP_MS = 600;

export const SEND_INVITES_USAGE = `Usage:
  pnpm admin:send-invites --emails a@x.com,b@y.com --dry-run
      prints who would get an invite email (confirmed waitlist addresses without an
      invite yet), in which language; creates nothing, sends nothing
  pnpm admin:send-invites --emails a@x.com,b@y.com --confirm <number>
      creates the invites and emails them; <number> must equal the number of people
      the dry run listed`;

export type ParsedArgs =
  { ok: true; options: SendInvitesOptions } | { ok: false; message: string };

export function parseSendInvitesArgs(argv: string[]): ParsedArgs {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: false,
      options: {
        emails: { type: "string" },
        "dry-run": { type: "boolean" },
        confirm: { type: "string" },
      },
    });
  } catch {
    return { ok: false, message: "Unknown or malformed option." };
  }
  const emails = (parsed.values.emails ?? "")
    .split(",")
    .map((email) => email.trim())
    .filter(Boolean);
  if (emails.length === 0) {
    return { ok: false, message: "Pass --emails with at least one address." };
  }
  return {
    ok: true,
    options: {
      emails,
      dryRun: parsed.values["dry-run"] ?? false,
      confirm: parsed.values.confirm,
    },
  };
}

const indent = (emails: string[]) => emails.map((email) => `  ${email}`);

/** Runs the sender; returns the process exit code (0 done, 1 refused or stopped). */
export async function runSendInvites(
  options: SendInvitesOptions,
  deps: SendInvitesDeps,
): Promise<number> {
  const { out } = deps;
  const emails = [...new Set(options.emails.map(normalizeEmail))].filter(
    Boolean,
  );

  const rows = await deps.repo.findConfirmedWaitlist(emails);
  const byEmail = new Map(rows.map((row) => [row.email, row]));
  const invited = await deps.repo.findInvitedWaitlistIds(
    rows.map((row) => row.id),
  );
  const recipients = emails.flatMap((email) => {
    const row = byEmail.get(email);
    return row && !invited.has(row.id) ? [row] : [];
  });
  const alreadyInvited = emails.filter((email) => {
    const row = byEmail.get(email);
    return row !== undefined && invited.has(row.id);
  });
  const notConfirmed = emails.filter((email) => !byEmail.has(email));

  out(`Links point to: ${deps.baseUrl}   Email transport: ${deps.transport}`);
  out(`To invite (${recipients.length}):`);
  for (const row of recipients) {
    out(
      `  ${row.email}\t${row.locale}\t${deps.baseUrl}/${row.locale}/invite/<new code>`,
    );
  }
  if (alreadyInvited.length > 0) {
    out(`Skipped, already invited (${alreadyInvited.length}):`);
    indent(alreadyInvited).forEach(out);
  }
  if (notConfirmed.length > 0) {
    out(
      `Skipped, not on the waitlist or not confirmed (${notConfirmed.length}):`,
    );
    indent(notConfirmed).forEach(out);
  }

  if (options.dryRun) {
    out("Dry run: no invite created, no email sent.");
    return 0;
  }
  if (recipients.length === 0) {
    out("Nobody to invite: no email sent.");
    return 0;
  }
  if (deps.transport === "resend" && !deps.baseUrl.startsWith("https://")) {
    out(
      "Refused: real emails need https links. Set NEXT_PUBLIC_SITE_URL to the live site.",
    );
    return 1;
  }
  if (options.confirm !== String(recipients.length)) {
    out(
      `Refused: nothing sent. Check the list above, then run again with --confirm ${recipients.length}.`,
    );
    return 1;
  }

  const mailer = await deps.getMailer();
  const sent: string[] = [];
  for (const [index, row] of recipients.entries()) {
    if (index > 0) await deps.pause(SEND_GAP_MS);
    const { code, codeHash } = newInviteCode();
    if (!(await deps.repo.insertInviteIfNone(codeHash, row.id))) {
      out(`  skipped ${row.email}: invited meanwhile by another run`);
      continue;
    }
    try {
      await mailer.sendInvite({
        to: row.email,
        locale: row.locale,
        inviteUrl: `${deps.baseUrl}/${row.locale}/invite/${code}`,
      });
    } catch (error) {
      let removed = false;
      try {
        removed = await deps.repo.deleteUnusedInvite(codeHash);
      } catch {
        removed = false;
      }
      out(`Stopped. Sent (${sent.length}):`);
      indent(sent).forEach(out);
      out(`Email failed (${describeError(error)}):`);
      out(`  ${row.email}`);
      const rest = recipients.slice(index + 1).map((r) => r.email);
      if (rest.length > 0) {
        out(`Not attempted (${rest.length}):`);
        indent(rest).forEach(out);
      }
      out(
        removed
          ? "The failed person's invite was removed. Run the same command again (dry run first): it continues with the people not yet invited."
          : "WARNING: the failed person's invite could not be removed, so a rerun will skip them. Ask for help before retrying.",
      );
      return 1;
    }
    sent.push(row.email);
    out(`  sent ${row.email}`);
  }
  out(`Done: ${sent.length} invite email(s) sent.`);
  return 0;
}
