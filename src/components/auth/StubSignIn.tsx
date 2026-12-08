"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { useHydrated } from "@/lib/use-hydrated";
import { STUB_USER_COOKIE, STUB_USER_ID_PATTERN } from "@/server/auth/mode";

const field =
  "bg-surface text-text focus-visible:outline-accent h-12 w-full rounded-xl border px-4 text-base focus-visible:outline-2 focus-visible:outline-offset-2";

type Labels = {
  notice: string;
  label: string;
  hint: string;
  invalid: string;
  submit: string;
};

/**
 * Local and e2e stand-in for Clerk's sign-in: sets the ts_test_user cookie, which the
 * stub auth mode reads as a signed-in user. Rendered only when AUTH_MODE is stub, which
 * the environment schema refuses on Vercel.
 */
export function StubSignIn({
  locale,
  labels,
}: {
  locale: string;
  labels: Labels;
}) {
  const id = useId();
  const router = useRouter();
  const [invalid, setInvalid] = useState(false);
  // Disabled until hydrated: before that a submit would be a native GET that sets no
  // cookie. Same element and label either way, so nothing shifts.
  const mounted = useHydrated();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("userId") ?? "");
    if (!STUB_USER_ID_PATTERN.test(value)) {
      setInvalid(true);
      return;
    }
    document.cookie = `${STUB_USER_COOKIE}=${value}; path=/; SameSite=Lax`;
    router.push(`/${locale}/app`);
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-md flex-col gap-3">
      <p className="text-muted text-sm">{labels.notice}</p>
      <label htmlFor={id} className="text-sm font-semibold">
        {labels.label}
      </label>
      <input
        id={id}
        name="userId"
        required
        maxLength={64}
        autoComplete="off"
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-hint ${id}-error` : `${id}-hint`}
        className={field}
      />
      <p id={`${id}-hint`} className="text-muted text-sm">
        {labels.hint}
      </p>
      {invalid ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-semibold">
          {labels.invalid}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={!mounted}
        className="disabled:cursor-not-allowed disabled:opacity-60"
      >
        {labels.submit}
      </Button>
    </form>
  );
}
