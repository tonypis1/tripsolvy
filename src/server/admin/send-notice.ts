import { parseArgs } from "node:util";
import { SEND_GAP_MS } from "@/server/admin/send-invites";
import type { EmailLocale } from "@/server/email/mailer";
import { describeError } from "@/server/log";
import type { NoticeRepository } from "@/server/waitlist/notices";

/**
 * The beta notice to the waitlist (D45), behind `pnpm admin:send-notice`.
 *
 * The privacy notice that waitlist members accepted promised an email to everyone on
 * the waitlist for important changes. The beta texts (D44) add new uses of data, so
 * every CONFIRMED waitlist address gets one short email, invited or not, in its own
 * language: the beta is opening, the legal texts changed on LEGAL.lastUpdated, with
 * links to them, and not everyone is invited in the first round.
 *
 * Same guards as admin:send-invites: a dry run writes nothing and builds no mailer;
 * `--confirm` must equal the number of people this run will email; each address is
 * recorded in waitlist_notices BEFORE its email, so a rerun never emails it twice; the
 * first failed email removes its record and stops the run, and the same command can
 * be run again. A separate command (not a mode of send-invites) because it takes no
 * list: it always goes to the whole confirmed waitlist.
 */

/** The notice key in waitlist_notices. A future notice gets a new key. */
export const BETA_NOTICE = "beta-2026-12";

export type SendNoticeOptions = {
  dryRun: boolean;
  /** The number of recipients, as typed by the operator. */
  confirm: string | undefined;
};

export type NoticeMailer = {
  sendBetaNotice(args: {
    to: string;
    locale: EmailLocale;
    siteUrl: string;
  }): Promise<void>;
};

export type SendNoticeDeps = {
  repo: NoticeRepository;
  /** Site origin for the links, without a trailing slash. */
  baseUrl: string;
  transport: "resend" | "log";
  /** Built only for a real send. */
  getMailer: () => Promise<NoticeMailer>;
  out: (line: string) => void;
  pause: (ms: number) => Promise<void>;
};

export const SEND_NOTICE_USAGE = `Usage:
  pnpm admin:send-notice --dry-run
      prints who would get the beta notice (every confirmed waitlist address that
      has not received it yet), in which language; records nothing, sends nothing
  pnpm admin:send-notice --confirm <number>
      sends it; <number> must equal the number of people the dry run listed`;

export type ParsedNoticeArgs =
  { ok: true; options: SendNoticeOptions } | { ok: false; message: string };

export function parseSendNoticeArgs(argv: string[]): ParsedNoticeArgs {
  try {
    const { values } = parseArgs({
      args: argv,
      allowPositionals: false,
      options: {
        "dry-run": { type: "boolean" },
        confirm: { type: "string" },
      },
    });
    return {
      ok: true,
      options: { dryRun: values["dry-run"] ?? false, confirm: values.confirm },
    };
  } catch {
    return { ok: false, message: "Unknown or malformed option." };
  }
}

const indent = (emails: string[]) => emails.map((email) => `  ${email}`);

/** Runs the sender; returns the process exit code (0 done, 1 refused or stopped). */
export async function runSendNotice(
  options: SendNoticeOptions,
  deps: SendNoticeDeps,
): Promise<number> {
  const { out } = deps;
  const recipients = await deps.repo.findConfirmedWithout(BETA_NOTICE);
  const already = await deps.repo.countSent(BETA_NOTICE);

  out(`Links point to: ${deps.baseUrl}   Email transport: ${deps.transport}`);
  out(`To notify (${recipients.length}):`);
  for (const row of recipients) out(`  ${row.email}\t${row.locale}`);
  if (already > 0) out(`Already notified: ${already}`);

  if (options.dryRun) {
    out("Dry run: nothing recorded, no email sent.");
    return 0;
  }
  if (recipients.length === 0) {
    out("Nobody to notify: no email sent.");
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
    if (!(await deps.repo.claim(row.id, BETA_NOTICE))) {
      out(`  skipped ${row.email}: notified meanwhile by another run`);
      continue;
    }
    try {
      await mailer.sendBetaNotice({
        to: row.email,
        locale: row.locale,
        siteUrl: deps.baseUrl,
      });
    } catch (error) {
      let released = true;
      try {
        await deps.repo.release(row.id, BETA_NOTICE);
      } catch {
        released = false;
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
        released
          ? "Run the same command again (dry run first): it continues with the people not yet notified."
          : "WARNING: the failed person stays recorded as notified, so a rerun will skip them. Ask for help before retrying.",
      );
      return 1;
    }
    sent.push(row.email);
    out(`  sent ${row.email}`);
  }
  out(`Done: ${sent.length} notice email(s) sent.`);
  return 0;
}
