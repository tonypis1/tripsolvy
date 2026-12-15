"use client";

import { useClerk } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useId, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";

type Locale = "en" | "it";

const noop = () => () => {};

const field =
  "bg-surface text-text border-muted focus-visible:outline-accent h-12 rounded-xl border px-4 text-base focus-visible:outline-2 focus-visible:outline-offset-2";
const card = "bg-surface flex flex-col gap-3 rounded-2xl p-5";

async function patch(body: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Signs out of Clerk after the account is gone (Clerk mode only). */
function ClerkSignOut({ to }: { to: string }) {
  const clerk = useClerk();
  void clerk.signOut({ redirectUrl: to });
  return null;
}

/**
 * The account page's controls (Task 21): language, pass reminders, data download and
 * account deletion with a typed confirmation. Each setting saves on change and says so.
 */
export function AccountSettings({
  locale,
  passReminders,
  clerk,
}: {
  locale: Locale;
  passReminders: boolean;
  /** True when Clerk is the auth stack: its session is ended on the client too. */
  clerk: boolean;
}) {
  const t = useTranslations("Account");
  const languages = useTranslations("Language");
  const router = useRouter();
  const id = useId();
  const [reminders, setReminders] = useState(passReminders);
  const [status, setStatus] = useState<"saved" | "error" | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState<"mismatch" | "error" | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const word = t("delete.word");
  // True once hydrated: the e2e waits for it before typing into the forms.
  const hydrated = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

  async function changeLanguage(next: Locale) {
    if (next === locale) return;
    if (await patch({ locale: next })) {
      router.push(`/${next}/app/account`);
    } else {
      setStatus("error");
    }
  }

  async function changeReminders(next: boolean) {
    setReminders(next);
    const ok = await patch({ passReminders: next });
    if (!ok) setReminders(!next);
    setStatus(ok ? "saved" : "error");
  }

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deleting) return;
    if (confirmText.trim() !== word) {
      setDeleteError("mismatch");
      return;
    }
    setDeleteError(null);
    setDeleting(true);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      if (!res.ok) throw new Error(String(res.status));
      if (clerk) setDeleted(true);
      else router.push(`/${locale}`);
    } catch {
      setDeleteError("error");
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6" data-hydrated={hydrated || undefined}>
      {deleted ? <ClerkSignOut to={`/${locale}`} /> : null}
      <section aria-labelledby={`${id}-settings`} className={card}>
        <h2
          id={`${id}-settings`}
          className="font-heading text-xl font-extrabold"
        >
          {t("settings.title")}
        </h2>
        <label htmlFor={`${id}-lang`} className="text-sm font-semibold">
          {t("settings.language")}
        </label>
        <select
          id={`${id}-lang`}
          className={field}
          value={locale}
          onChange={(event) =>
            void changeLanguage(event.target.value as Locale)
          }
        >
          <option value="en">{languages("en")}</option>
          <option value="it">{languages("it")}</option>
        </select>
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input
            type="checkbox"
            className="accent-accent size-5"
            checked={reminders}
            onChange={(event) => void changeReminders(event.target.checked)}
          />
          {t("settings.reminders")}
        </label>
        <p role="status" className="text-muted text-sm">
          {status ? t(`settings.${status}`) : ""}
        </p>
      </section>

      <section aria-labelledby={`${id}-photos`} className={card}>
        <h2 id={`${id}-photos`} className="font-heading text-xl font-extrabold">
          {t("photos.title")}
        </h2>
        <p className="text-muted">{t("photos.body")}</p>
      </section>

      <section aria-labelledby={`${id}-export`} className={card}>
        <h2 id={`${id}-export`} className="font-heading text-xl font-extrabold">
          {t("export.title")}
        </h2>
        <p className="text-muted">{t("export.body")}</p>
        <div>
          <a
            href="/api/account/export"
            download
            className="bg-surface-2 text-text focus-visible:outline-accent inline-flex min-h-11 items-center rounded-full border border-current/20 px-5 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {t("export.button")}
          </a>
        </div>
      </section>

      <section
        aria-labelledby={`${id}-delete`}
        className={`${card} border-danger border-2`}
      >
        <h2 id={`${id}-delete`} className="font-heading text-xl font-extrabold">
          {t("delete.title")}
        </h2>
        <p>{t("delete.body")}</p>
        <form className="flex flex-col gap-3" onSubmit={(e) => void remove(e)}>
          <label htmlFor={`${id}-confirm`} className="text-sm font-semibold">
            {t("delete.label", { word })}
          </label>
          <input
            id={`${id}-confirm`}
            className={field}
            autoComplete="off"
            value={confirmText}
            onChange={(event) => setConfirmText(event.target.value)}
            aria-describedby={deleteError ? `${id}-delete-error` : undefined}
          />
          {deleteError ? (
            <p
              id={`${id}-delete-error`}
              role="alert"
              className="border-danger rounded-xl border-2 p-3 font-semibold"
            >
              {t(`delete.${deleteError}`, { word })}
            </p>
          ) : null}
          <div>
            <Button type="submit" aria-disabled={deleting}>
              {deleting ? t("delete.pending") : t("delete.button")}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
