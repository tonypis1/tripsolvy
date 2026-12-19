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
import type { CityCode } from "@/config/cities";
import { PRICES } from "@/config/pricing";
import type { PurchaseProduct } from "@/server/db/schema";
import { FREE_TIER } from "@/config/pricing";
import {
  BudgetAlertEmail,
  type BudgetAlertCopy,
} from "./templates/BudgetAlertEmail";
import { ConfirmEmail, type ConfirmEmailCopy } from "./templates/ConfirmEmail";
import { LEGAL } from "@/config/legal";
import { BetaNoticeEmail } from "./templates/BetaNoticeEmail";
import { InviteEmail } from "./templates/InviteEmail";
import { PassExpiringEmail } from "./templates/PassExpiringEmail";
import { ReceiptEmail } from "./templates/ReceiptEmail";
import { WelcomeEmail } from "./templates/WelcomeEmail";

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
      /** ISO 8601: Resend sends it then (at most 30 days ahead). */
      scheduledAt?: string;
    }): Promise<{
      data: { id?: string } | null;
      error: { name?: string; statusCode?: number | null } | null;
    }>;
    /** Cancels a scheduled email. Optional only so older test fakes still type-check. */
    cancel?(id: string): Promise<{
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
  /** After the invite is redeemed, once (Task 20). */
  sendWelcome(args: {
    to: string;
    locale: EmailLocale;
    appUrl: string;
  }): Promise<void>;
  /** On a paid test Checkout Session: "test purchase — no charge". */
  sendReceipt(args: {
    to: string;
    locale: EmailLocale;
    product: PurchaseProduct;
    amountEur: number;
    appUrl: string;
  }): Promise<void>;
  /**
   * Schedules the "pass ends in about 6 hours" email for `expiresAt − 6 h` (Resend
   * scheduled sending). Returns the Resend id, or `local:…` when nothing was handed to
   * Resend (log transport, preview drop), so the pass is not retried on every request.
   */
  schedulePassExpiring(args: {
    to: string;
    locale: EmailLocale;
    expiresAt: Date;
    city: CityCode | null;
    appUrl: string;
    optOutUrl: string;
  }): Promise<string>;
  /** Cancels a scheduled email. `local:…` ids are a no-op. */
  cancelScheduled(id: string): Promise<void>;
  /**
   * The one-off beta notice to a confirmed waitlist address (D45, admin:send-notice):
   * the beta opens, the legal texts changed on LEGAL.lastUpdated, links to them.
   */
  sendBetaNotice(args: {
    to: string;
    locale: EmailLocale;
    /** The site origin, without a trailing slash. */
    siteUrl: string;
  }): Promise<void>;
  /** The beta invite (Task 25's send script only). */
  sendInvite(args: {
    to: string;
    locale: EmailLocale;
    inviteUrl: string;
  }): Promise<void>;
};

export type EmailLocale = "en" | "it";

/** The pass reminder goes out this long before the pass ends. */
export const PASS_REMINDER_LEAD_MS = 6 * 60 * 60 * 1000;

const LOCAL_ID_PREFIX = "local:";

const PRODUCT_PRICE_EUR: Record<PurchaseProduct, number> = {
  trip_pass: PRICES.tripPass.cents / 100,
  check_pack: PRICES.checkPack.cents / 100,
  annual: PRICES.annual.cents / 100,
};

/** The listed price of a product, in euros (beta: never charged). */
export function productPriceEur(product: PurchaseProduct): number {
  return PRODUCT_PRICE_EUR[product];
}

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

    async sendWelcome({ to, locale, appUrl }) {
      await deliver("welcome", to, async () => {
        const t = translator(locale, "Email.welcome");
        const copy = {
          preheader: t("preheader"),
          title: t("title", { brand: brand.name }),
          intro: t("intro", {
            brand: brand.name,
            now: FREE_TIER.now,
            check: FREE_TIER.check,
          }),
          how: t("how"),
          button: t("button"),
          fallback: common(locale, "fallback"),
          footer: common(locale, "footer"),
        };
        return {
          subject: t("subject", { brand: brand.name }),
          html: await render(
            WelcomeEmail({ lang: locale, brandName: brand.name, copy, appUrl }),
          ),
        };
      });
    },

    async sendReceipt({ to, locale, product, amountEur, appUrl }) {
      await deliver("receipt", to, async () => {
        const t = translator(locale, "Email.receipt");
        const name = translator(locale, "Email.products")(product);
        const price = new Intl.NumberFormat(
          locale === "it" ? "it-IT" : "en-IE",
          {
            style: "currency",
            currency: "EUR",
          },
        ).format(amountEur);
        const copy = {
          preheader: t("preheader"),
          title: t("title"),
          testLine: t("testLine"),
          product: t("product", { product: name }),
          price: t("price", { price }),
          button: t("button"),
          fallback: common(locale, "fallback"),
          footer: common(locale, "footer"),
        };
        return {
          subject: t("subject", { brand: brand.name, product: name }),
          html: await render(
            ReceiptEmail({ lang: locale, brandName: brand.name, copy, appUrl }),
          ),
        };
      });
    },

    async schedulePassExpiring({
      to,
      locale,
      expiresAt,
      city,
      appUrl,
      optOutUrl,
    }) {
      const scheduledAt = new Date(
        expiresAt.getTime() - PASS_REMINDER_LEAD_MS,
      ).toISOString();
      const id = await deliver(
        "pass reminder",
        to,
        async () => {
          const t = translator(locale, "Email.passExpiring");
          const cityName =
            city && city !== "other"
              ? translator(locale, "Check.cities")(city)
              : null;
          const copy = {
            preheader: t("preheader"),
            title: t("title"),
            body: cityName ? t("body", { city: cityName }) : t("bodyNoCity"),
            button: t("button"),
            fallback: common(locale, "fallback"),
            optOut: t("optOut"),
            footer: common(locale, "footer"),
          };
          return {
            subject: t("subject", { brand: brand.name }),
            html: await render(
              PassExpiringEmail({
                lang: locale,
                brandName: brand.name,
                copy,
                appUrl,
                optOutUrl,
              }),
            ),
            headers: { "List-Unsubscribe": `<${optOutUrl}>` },
          };
        },
        scheduledAt,
      );
      return id ?? `${LOCAL_ID_PREFIX}${crypto.randomUUID()}`;
    },

    async cancelScheduled(id) {
      if (id.startsWith(LOCAL_ID_PREFIX)) return;
      if (!resend?.emails.cancel) {
        throw new Error("This Resend client cannot cancel scheduled emails");
      }
      const { error } = await resend.emails.cancel(id);
      if (error) {
        throw new Error(
          `Resend did not cancel the scheduled email (${error.name ?? "unknown_error"}, status ${error.statusCode ?? "n/a"})`,
        );
      }
    },

    async sendBetaNotice({ to, locale, siteUrl }) {
      await deliver("beta notice", to, async () => {
        const t = translator(locale, "Email.betaNotice");
        const date = new Intl.DateTimeFormat(
          locale === "it" ? "it-IT" : "en-GB",
          { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" },
        ).format(new Date(`${LEGAL.lastUpdated}T00:00:00Z`));
        const copy = {
          preheader: t("preheader"),
          title: t("title", { brand: brand.name }),
          intro: t("intro", { brand: brand.name }),
          round: t("round"),
          changes: t("changes", { date }),
          leave: t("leave"),
          why: t("why"),
        };
        const links = (["privacy", "terms", "cookies"] as const).map(
          (page) => ({ label: t(page), url: `${siteUrl}/${locale}/${page}` }),
        );
        return {
          subject: t("subject", { brand: brand.name }),
          html: await render(
            BetaNoticeEmail({
              lang: locale,
              brandName: brand.name,
              copy,
              links,
            }),
          ),
        };
      });
    },

    async sendInvite({ to, locale, inviteUrl }) {
      await deliver("invite", to, async () => {
        const t = translator(locale, "Email.invite");
        const copy = {
          preheader: t("preheader", { brand: brand.name }),
          title: t("title"),
          intro: t("intro", { brand: brand.name }),
          button: t("button"),
          fallback: common(locale, "fallback"),
          personal: t("personal"),
          why: t("why", { brand: brand.name }),
        };
        return {
          subject: t("subject", { brand: brand.name }),
          html: await render(
            InviteEmail({
              lang: locale,
              brandName: brand.name,
              copy,
              inviteUrl,
            }),
          ),
        };
      });
    },
  };

  /**
   * The shared path of the product emails: the preview allowlist, the production ban on
   * the log transport (both before rendering), then the log sink or Resend. Returns the
   * Resend id, or null when nothing was handed to Resend.
   */
  async function deliver(
    label: string,
    rawTo: string,
    build: () => Promise<{
      subject: string;
      html: string;
      headers?: Record<string, string>;
    }>,
    scheduledAt?: string,
  ): Promise<string | null> {
    const to = rawTo.trim().toLowerCase();
    if (env.VERCEL_ENV === "preview" && !allowlist.has(to)) {
      warn(
        `[email] dropped ${label} to ${maskEmail(to)}: preview recipient not in the allowlist`,
      );
      return null;
    }
    if (env.EMAIL_TRANSPORT === "log" && env.VERCEL_ENV === "production") {
      throw new Error("The log email transport is not allowed in production");
    }
    const { subject, html, headers = {} } = await build();
    const text = toPlainText(html);
    if (env.EMAIL_TRANSPORT === "log") {
      await logSink({ to, subject, html, text });
      return null;
    }
    const { data, error } = await resend!.emails.send({
      from: sender,
      to: [to],
      replyTo: sender,
      subject,
      html,
      text,
      headers,
      ...(scheduledAt ? { scheduledAt } : {}),
    });
    if (error) {
      throw new Error(
        `Resend rejected the ${label} email (${error.name ?? "unknown_error"}, status ${error.statusCode ?? "n/a"})`,
      );
    }
    return data?.id ?? null;
  }
}

function translator(locale: EmailLocale, namespace: string) {
  return createTranslator({
    locale,
    messages: messagesByLocale[locale],
    namespace: namespace as "Email",
  }) as unknown as (
    key: string,
    values?: Record<string, string | number>,
  ) => string;
}

function common(locale: EmailLocale, key: "fallback" | "footer"): string {
  return translator(locale, "Email")(key);
}
