import "server-only";
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createTranslator } from "next-intl";
import { render, toPlainText } from "react-email";
import { Resend } from "resend";
import { brand } from "@/config/brand";
import type { ServerEnv } from "@/env/server";
import type { BudgetLevel } from "@/server/budget/levels";
import type { Mailer } from "@/server/waitlist/types";
import en from "../../../messages/en.json";
import it from "../../../messages/it.json";
import {
  BudgetAlertEmail,
  type BudgetAlertCopy,
} from "./templates/BudgetAlertEmail";
import { ConfirmEmail, type ConfirmEmailCopy } from "./templates/ConfirmEmail";

/** The slice of the Resend client the mailer uses (injected and mocked in tests). */
export type ResendLike = {
  emails: {
    send(payload: {
      from: string;
      to: string[];
      replyTo: string;
      subject: string;
      html: string;
      text: string;
      headers: Record<string, string>;
    }): Promise<{
      data: unknown;
      error: { name?: string; statusCode?: number | null } | null;
    }>;
  };
};

/** What the log transport records. Contains URLs by design: local and e2e use only. */
export type SentEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Absent on non-waitlist mail (the founder budget alert has no links). */
  confirmUrl?: string;
  unsubscribeUrl?: string;
};

/** Everything the app can send. The waitlist `Mailer` is a subset. */
export type AppMailer = Mailer & {
  /** Founder-only alert (Italian, no user data) when spend crosses a budget level. */
  sendBudgetAlert(args: {
    to: string;
    level: Exclude<BudgetLevel, "ok">;
    spentEur: number;
    ceilingEur: number;
  }): Promise<void>;
};

export type MailerDeps = {
  resend?: ResendLike;
  logSink?: (msg: SentEmail) => void | Promise<void>;
  /** Receives the masked "dropped on preview" notice. Defaults to console.warn. */
  warn?: (message: string) => void;
};

const messagesByLocale = { en, it };
const sender = `${brand.name} <${brand.supportEmail}>`;

/** `ada@example.com` -> `a***@example.com`. Never log a full address. */
export function maskEmail(address: string): string {
  const at = address.lastIndexOf("@");
  if (at < 1) return "***";
  return `${address.slice(0, 1)}***${address.slice(at)}`;
}

function parseAllowlist(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry.length > 0),
  );
}

// Local and e2e only. Vercel's filesystem is read-only except /tmp, and production
// must never write recipients and tokens to disk (the mailer refuses, see below).
async function appendToLocalLog(msg: SentEmail): Promise<void> {
  const dir = path.join(process.cwd(), ".tmp");
  await mkdir(dir, { recursive: true });
  await appendFile(path.join(dir, "emails.jsonl"), `${JSON.stringify(msg)}\n`);
}

const eur = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
});

const BUDGET_ALERT_TEXT: Record<
  Exclude<BudgetLevel, "ok">,
  { pct: number; subject: string; next: string }
> = {
  warn50: {
    pct: 50,
    subject: "ha raggiunto il 50% del budget mensile",
    next: "Nessuna azione automatica: è solo un avviso. Le richieste AI continuano normalmente.",
  },
  warn80: {
    pct: 80,
    subject: "ha raggiunto l'80% del budget mensile",
    next: "Nessuna azione automatica: è solo un avviso. Le richieste AI continuano normalmente, ma il tetto si avvicina.",
  },
  free_paused: {
    pct: 100,
    subject:
      "ha raggiunto il 100% del budget mensile: richieste gratuite in pausa",
    next: "Da ora le richieste AI gratuite e anonime sono rifiutate prima di ogni chiamata a pagamento. Chi ha un pass continua a usare il servizio. Se spendi oltre il 120% del tetto, si fermano tutte le richieste.",
  },
  all_paused: {
    pct: 120,
    subject:
      "ha superato il 120% del budget mensile: tutte le richieste AI in pausa",
    next: "Da ora tutte le richieste AI sono rifiutate, anche quelle dei possessori di pass, fino al mese successivo o a una tua decisione di alzare il tetto.",
  },
};

export function createMailer(env: ServerEnv, deps: MailerDeps = {}): AppMailer {
  let resend: ResendLike | undefined = deps.resend;
  if (env.EMAIL_TRANSPORT === "resend" && !resend) {
    if (!env.RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY is required for the resend transport");
    }
    resend = new Resend(env.RESEND_API_KEY) as unknown as ResendLike;
  }
  const warn = deps.warn ?? ((message: string) => console.warn(message));
  // Vercel's filesystem is read-only (a deployment can still be configured with the
  // log transport): there, log one masked line instead of writing a file.
  const logSink =
    deps.logSink ??
    (env.VERCEL
      ? (msg: SentEmail) =>
          warn(
            `[email] log transport: email for ${maskEmail(msg.to)} not sent (EMAIL_TRANSPORT=log)`,
          )
      : appendToLocalLog);
  const allowlist = parseAllowlist(env.WAITLIST_EMAIL_ALLOWLIST);

  return {
    async sendConfirmation({ to: rawTo, locale, confirmUrl, unsubscribeUrl }) {
      const to = rawTo.trim().toLowerCase();
      if (env.VERCEL_ENV === "preview" && !allowlist.has(to)) {
        warn(
          `[email] dropped confirmation to ${maskEmail(to)}: preview recipient not in the allowlist`,
        );
        return;
      }
      // Checked before rendering: production never logs recipients and tokens.
      if (env.EMAIL_TRANSPORT === "log" && env.VERCEL_ENV === "production") {
        throw new Error("The log email transport is not allowed in production");
      }

      const t = createTranslator({
        locale,
        messages: messagesByLocale[locale],
        namespace: "Email.confirm",
      });
      const copy: ConfirmEmailCopy = {
        preheader: t("preheader", { brand: brand.name }),
        title: t("title", { brand: brand.name }),
        intro: t("intro", { brand: brand.name }),
        button: t("button"),
        expiry: t("expiry"),
        fallback: t("fallback"),
        why: t("why", { brand: brand.name }),
        promise: t("promise", { brand: brand.name }),
        unsubscribe: t("unsubscribe"),
      };
      const subject = t("subject", { brand: brand.name });
      const html = await render(
        ConfirmEmail({
          lang: locale,
          brandName: brand.name,
          copy,
          confirmUrl,
          unsubscribeUrl,
        }),
      );
      const text = toPlainText(html);

      if (env.EMAIL_TRANSPORT === "log") {
        await logSink({ to, subject, html, text, confirmUrl, unsubscribeUrl });
        return;
      }

      const { error } = await resend!.emails.send({
        from: sender,
        to: [to],
        replyTo: sender,
        subject,
        html,
        text,
        headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` },
      });
      if (error) {
        // Only the error name and status: the message can echo the address.
        throw new Error(
          `Resend rejected the confirmation email (${error.name ?? "unknown_error"}, status ${error.statusCode ?? "n/a"})`,
        );
      }
    },

    async sendBudgetAlert({ to: rawTo, level, spentEur, ceilingEur }) {
      const to = rawTo.trim().toLowerCase();
      if (env.VERCEL_ENV === "preview" && !allowlist.has(to)) {
        warn(
          `[email] dropped budget alert to ${maskEmail(to)}: preview recipient not in the allowlist`,
        );
        return;
      }
      if (env.EMAIL_TRANSPORT === "log" && env.VERCEL_ENV === "production") {
        throw new Error("The log email transport is not allowed in production");
      }

      const text = BUDGET_ALERT_TEXT[level];
      const subject = `${brand.name} ${text.subject}`;
      const copy: BudgetAlertCopy = {
        preheader: subject,
        title: subject,
        figures: `Speso questo mese: ${eur.format(spentEur)} su ${eur.format(ceilingEur)} (soglia ${text.pct}%).`,
        next: text.next,
      };
      const html = await render(
        BudgetAlertEmail({ brandName: brand.name, copy }),
      );
      const plain = toPlainText(html);

      if (env.EMAIL_TRANSPORT === "log") {
        await logSink({ to, subject, html, text: plain });
        return;
      }

      const { error } = await resend!.emails.send({
        from: sender,
        to: [to],
        replyTo: sender,
        subject,
        html,
        text: plain,
        headers: {},
      });
      if (error) {
        throw new Error(
          `Resend rejected the budget alert (${error.name ?? "unknown_error"}, status ${error.statusCode ?? "n/a"})`,
        );
      }
    },
  };
}
