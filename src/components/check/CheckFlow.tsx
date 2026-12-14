"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { FeedbackThumbs } from "@/components/app/FeedbackThumbs";
import { OfflineNotice } from "@/components/app/OfflineNotice";
import {
  PaywallPrompt,
  type PaywallReason,
} from "@/components/app/PaywallPrompt";
import { SignUpPrompt } from "@/components/app/SignUpPrompt";
import { Button } from "@/components/ui/Button";
import type { CityCode } from "@/config/cities";
import { track } from "@/lib/analytics";
import { resizeImage } from "@/lib/resize-image";
import { useOnline } from "@/lib/use-online";
import type { CheckResult } from "@/server/check/schema";
import { CheckErrors, toErrorKey, type CheckErrorKey } from "./CheckErrors";
import { CityPicker } from "./CityPicker";
import { PhotoPicker } from "./PhotoPicker";
import { ShareButton } from "./ShareButton";
import { VerdictCard } from "./VerdictCard";

const MAX_CONTEXT_CHARS = 140;

type View =
  | { kind: "form" }
  | { kind: "result"; result: CheckResult }
  | { kind: "paywall"; reason: PaywallReason; passCity?: CityCode }
  | { kind: "signUp" };

type Answer = { result?: CheckResult; error?: unknown; passCity?: CityCode };

/**
 * The Check screen: pick a photo and a city, send the shrunk photo to /api/check and
 * show the verdict, the paywall (no credit left, or a pass for another city) or the
 * reason it did not work. An anonymous visitor out of credit is asked to sign up instead
 * of being shown the products (the rest of the free tier needs an account, D9b). Focus
 * follows the content: the verdict or prompt heading when one appears, the photo button
 * when starting over.
 */
export function CheckFlow({
  defaultCity,
  actorKind,
  photoOptInEnabled,
}: {
  /** The active trip's city, or null: then the visitor picks one before sending. */
  defaultCity: CityCode | null;
  actorKind: "user" | "anon";
  photoOptInEnabled: boolean;
}) {
  const locale = useLocale();
  const t = useTranslations("Check");
  const contextId = useId();
  const errorId = `${contextId}-error`;
  const offlineId = `${contextId}-offline`;
  const online = useOnline();

  const [view, setView] = useState<View>({ kind: "form" });
  const [file, setFile] = useState<File | null>(null);
  const [city, setCity] = useState<CityCode | "">(defaultCity ?? "");
  const [note, setNote] = useState("");
  const [optIn, setOptIn] = useState(false);
  const [error, setError] = useState<CheckErrorKey | null>(null);
  const [pending, setPending] = useState(false);

  const photoInput = useRef<HTMLInputElement>(null);
  const citySelect = useRef<HTMLSelectElement>(null);
  const verdictHeading = useRef<HTMLHeadingElement>(null);
  const paywallHeading = useRef<HTMLHeadingElement>(null);
  // Which view just replaced the form, so the effect below moves focus once.
  const focusNext = useRef<"verdict" | "paywall" | "photo" | null>(null);

  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target === "verdict") verdictHeading.current?.focus();
    else if (target === "paywall") paywallHeading.current?.focus();
    else if (target === "photo") photoInput.current?.focus();
  }, [view]);

  useEffect(() => {
    if (error) track("error_shown", { type: error, service: "check" });
  }, [error]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !online) return;
    if (!file) {
      setError("noPhoto");
      photoInput.current?.focus();
      return;
    }
    if (!city) {
      setError("noCity");
      citySelect.current?.focus();
      return;
    }
    setError(null);
    setPending(true);
    try {
      let photo: Blob;
      try {
        photo = await resizeImage(file);
      } catch {
        setError("prepare");
        return;
      }
      const body = new FormData();
      body.set("image", photo, "photo.jpg");
      body.set("city", city);
      body.set("locale", locale);
      if (note.trim()) body.set("context", note.trim());
      if (photoOptInEnabled && optIn) body.set("savePhoto", "true");

      track("check_requested", { city });
      let response: Response;
      try {
        response = await fetch("/api/check", { method: "POST", body });
      } catch {
        setError("network");
        return;
      }
      const answer = (await response.json().catch(() => ({}))) as Answer;
      if (response.ok && answer.result) {
        focusNext.current = "verdict";
        setView({ kind: "result", result: answer.result });
        track("check_verdict_shown", {
          colour: answer.result.verdict,
          confidence: answer.result.confidence,
          beta: answer.result.beta,
        });
      } else if (answer.error === "no_credit" && actorKind === "anon") {
        focusNext.current = "paywall";
        setView({ kind: "signUp" });
        track("paywall_shown", { reason: "sign_up", service: "check" });
      } else if (answer.error === "no_credit") {
        focusNext.current = "paywall";
        setView({ kind: "paywall", reason: "no_credit" });
        track("paywall_shown", { reason: "no_credit", service: "check" });
      } else if (answer.error === "pass_other_city") {
        focusNext.current = "paywall";
        setView({
          kind: "paywall",
          reason: "pass_other_city",
          passCity: answer.passCity,
        });
        track("paywall_shown", { reason: "pass_other_city", service: "check" });
      } else {
        // A body the route did not write (e.g. the platform's 413) has no code.
        setError(
          response.status === 413 ? "too_large" : toErrorKey(answer.error),
        );
      }
    } finally {
      setPending(false);
    }
  }

  function startOver() {
    setFile(null);
    setOptIn(false);
    setNote("");
    setError(null);
    focusNext.current = "photo";
    setView({ kind: "form" });
  }

  if (view.kind !== "form") {
    return (
      <div className="flex flex-col gap-6">
        {view.kind === "result" ? (
          <>
            <VerdictCard
              result={view.result}
              headingRef={verdictHeading}
              savingsLink={
                <a
                  href={`/${locale}/how-we-calculate`}
                  className="focus-visible:outline-accent text-sm font-normal underline underline-offset-4 focus-visible:outline-2"
                >
                  {t("result.how")}
                </a>
              }
              share={
                <ShareButton
                  requestId={view.result.requestId}
                  city={view.result.city}
                />
              }
            />
            <FeedbackThumbs requestId={view.result.requestId} />
          </>
        ) : view.kind === "signUp" ? (
          <SignUpPrompt headingRef={paywallHeading} />
        ) : (
          <PaywallPrompt
            reason={view.reason}
            passCity={view.passCity}
            headingRef={paywallHeading}
          />
        )}
        <div>
          <Button variant="secondary" onClick={startOver}>
            {t("again")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      aria-busy={pending}
      noValidate
      className="flex flex-col gap-6"
    >
      <PhotoPicker
        file={file}
        onFile={(next) => {
          setFile(next);
          // Consent is per photo: a new choice starts unticked.
          setOptIn(false);
          if (error === "noPhoto") setError(null);
        }}
        showOptIn={photoOptInEnabled}
        optIn={optIn}
        onOptIn={setOptIn}
        invalid={error === "noPhoto"}
        describedBy={error === "noPhoto" ? errorId : undefined}
        inputRef={photoInput}
      />
      <CityPicker
        value={city}
        onChange={(next) => {
          setCity(next);
          if (error === "noCity") setError(null);
        }}
        invalid={error === "noCity"}
        describedBy={error === "noCity" ? errorId : undefined}
        selectRef={citySelect}
      />
      <div className="flex flex-col gap-2">
        <label htmlFor={contextId} className="text-sm font-semibold">
          {t("context.label")}
        </label>
        <input
          id={contextId}
          name="context"
          type="text"
          maxLength={MAX_CONTEXT_CHARS}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          aria-describedby={`${contextId}-hint`}
          className="bg-surface text-text border-muted focus-visible:outline-accent h-12 w-full rounded-xl border px-4 text-base focus-visible:outline-2 focus-visible:outline-offset-2"
        />
        <p id={`${contextId}-hint`} className="text-muted text-sm">
          {t("context.hint", { max: MAX_CONTEXT_CHARS })}
        </p>
      </div>
      {error ? <CheckErrors error={error} id={errorId} /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          aria-disabled={pending || !online}
          aria-describedby={online ? undefined : offlineId}
        >
          {pending ? t("pending") : t("submit")}
        </Button>
        {online ? null : <OfflineNotice id={offlineId} text={t("offline")} />}
        <p role="status" className="text-muted text-sm">
          {pending ? t("pending") : ""}
        </p>
      </div>
    </form>
  );
}
