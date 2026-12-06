"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useRef } from "react";
import { joinWaitlist } from "@/app/[locale]/waitlist/actions";
import { Button } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { track } from "@/lib/analytics";
import { FIELDS, type JoinState } from "./form-state";

const CITIES = [
  "rome",
  "paris",
  "barcelona",
  "lisbon",
  "amsterdam",
  "other",
] as const;
const PARTIES = [
  "solo",
  "couple",
  "friends",
  "family",
  "work",
  "other",
] as const;

const INITIAL: JoinState = { status: "idle" };

const field =
  "bg-surface text-text focus-visible:outline-accent h-12 w-full rounded-xl border px-4 text-base focus-visible:outline-2 focus-visible:outline-offset-2";
const label = "text-sm font-semibold";

/**
 * Waitlist sign-up. A native <form> posting to a server action: it works without
 * JavaScript, and useActionState adds inline errors, focus and a pending state.
 */
export function WaitlistForm({ locale }: { locale: string }) {
  const t = useTranslations("Waitlist.form");
  const [state, action, pending] = useActionState(joinWaitlist, INITIAL);
  const id = useId();
  const ids = {
    email: `${id}-email`,
    emailHint: `${id}-email-hint`,
    emailError: `${id}-email-error`,
    city: `${id}-city`,
    party: `${id}-party`,
    consent: `${id}-consent`,
    consentError: `${id}-consent-error`,
    consentPrivacy: `${id}-consent-privacy`,
    honeypot: `${id}-website`,
  };
  const emailRef = useRef<HTMLInputElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  // Whether the optional fields were filled at the last submit: the only
  // details the waitlist_submitted event carries (never the email itself).
  const submitted = useRef({ has_city: false, has_party: false });

  const errors = state.status === "error" ? state.errors : undefined;
  const formError = state.status === "error" ? state.formError : undefined;
  const values = state.status === "error" ? state.values : undefined;

  // After each answer: focus the first invalid field, or the status message.
  useEffect(() => {
    if (state.status === "error" && state.errors?.email) {
      emailRef.current?.focus();
    } else if (state.status === "error" && state.errors?.consent) {
      consentRef.current?.focus();
    } else if (state.status !== "idle") {
      statusRef.current?.focus();
    }
    if (state.status === "success") {
      track("waitlist_submitted", { locale, ...submitted.current });
    }
  }, [state, locale]);

  const privacyText = t.rich("consentPrivacy", {
    link: (chunks) => (
      <Link
        href="/faq#faq-privacy"
        className="text-accent font-semibold underline underline-offset-2"
      >
        {chunks}
      </Link>
    ),
  });

  return (
    <div className="flex flex-col gap-4">
      {state.status !== "success" && (
        <form
          action={action}
          onSubmit={(event) => {
            const data = new FormData(event.currentTarget);
            submitted.current = {
              has_city: Boolean(data.get(FIELDS.nextCity)),
              has_party: Boolean(data.get(FIELDS.travelParty)),
            };
          }}
          className="flex flex-col gap-5"
          noValidate
        >
          <input type="hidden" name={FIELDS.locale} value={locale} />

          <div className="flex flex-col gap-2">
            <label htmlFor={ids.email} className={label}>
              {t("email")}
            </label>
            <input
              ref={emailRef}
              id={ids.email}
              name={FIELDS.email}
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              defaultValue={values?.email}
              aria-invalid={errors?.email ? true : undefined}
              aria-describedby={
                errors?.email
                  ? `${ids.emailError} ${ids.emailHint}`
                  : ids.emailHint
              }
              className={`${field} ${errors?.email ? "border-danger" : "border-muted"}`}
            />
            <p id={ids.emailHint} className="text-muted text-sm">
              {t("emailHint")}
            </p>
            {errors?.email && (
              <p
                id={ids.emailError}
                className="text-danger text-sm font-semibold"
              >
                {t("errors.email")}
              </p>
            )}
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField
              id={ids.city}
              name={FIELDS.nextCity}
              label={t("city")}
              optional={t("optional")}
              placeholder={t("choose")}
              defaultValue={values?.nextCity}
              options={CITIES.map((value) => ({
                value,
                label: t(`cities.${value}`),
              }))}
            />
            <SelectField
              id={ids.party}
              name={FIELDS.travelParty}
              label={t("party")}
              optional={t("optional")}
              placeholder={t("choose")}
              defaultValue={values?.travelParty}
              options={PARTIES.map((value) => ({
                value,
                label: t(`parties.${value}`),
              }))}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-start gap-3">
              <input
                ref={consentRef}
                id={ids.consent}
                name={FIELDS.consent}
                type="checkbox"
                value="yes"
                required
                defaultChecked={values?.consent}
                aria-invalid={errors?.consent ? true : undefined}
                aria-describedby={
                  errors?.consent
                    ? `${ids.consentError} ${ids.consentPrivacy}`
                    : ids.consentPrivacy
                }
                className="accent-accent focus-visible:outline-accent mt-0.5 size-6 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
              />
              <div className="flex flex-col gap-1 text-sm leading-relaxed">
                <label htmlFor={ids.consent} className="cursor-pointer">
                  {t("consent")}
                </label>
                {/* Outside the label, so clicking the link never toggles the box;
                    tied to the checkbox through aria-describedby. */}
                <p id={ids.consentPrivacy}>{privacyText}</p>
              </div>
            </div>
            {errors?.consent && (
              <p
                id={ids.consentError}
                className="text-danger text-sm font-semibold"
              >
                {t("errors.consent")}
              </p>
            )}
          </div>

          {/* Honeypot: invisible to people and assistive tech; bots fill it. */}
          <div
            aria-hidden="true"
            className="absolute -left-[9999px] h-px w-px overflow-hidden"
          >
            <label htmlFor={ids.honeypot}>{t("honeypot")}</label>
            <input
              id={ids.honeypot}
              name={FIELDS.honeypot}
              type="text"
              tabIndex={-1}
              autoComplete="off"
              defaultValue=""
            />
          </div>

          <Button
            type="submit"
            disabled={pending}
            className="h-12 w-full text-base disabled:cursor-wait disabled:opacity-70 sm:w-auto sm:self-start sm:px-8"
          >
            {pending ? t("pending") : t("submit")}
          </Button>
        </form>
      )}

      <div ref={statusRef} role="status" tabIndex={-1} className="outline-none">
        {state.status === "success" && (
          <div className="bg-surface-2 rounded-[var(--radius)] p-6">
            <p className="font-heading text-accent-2 text-2xl font-extrabold">
              {t("successTitle")}
            </p>
            <p className="mt-2 leading-relaxed">{t("success")}</p>
          </div>
        )}
        {formError && (
          <p className="text-danger text-sm font-semibold">
            {t(`errors.${formError}`)}
          </p>
        )}
      </div>
    </div>
  );
}

function SelectField({
  id,
  name,
  label: text,
  optional,
  placeholder,
  defaultValue,
  options,
}: {
  id: string;
  name: string;
  label: string;
  optional: string;
  placeholder: string;
  defaultValue?: string;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={label}>
        {text} <span className="text-muted font-normal">({optional})</span>
      </label>
      <div className="relative">
        <select
          id={id}
          name={name}
          defaultValue={defaultValue ?? ""}
          className={`${field} border-muted cursor-pointer appearance-none pr-11`}
        >
          <option value="">{placeholder}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="text-muted pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2"
        />
      </div>
    </div>
  );
}
