"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

type Feedback = "up" | "down";

const thumb =
  "focus-visible:outline-accent inline-flex min-h-11 items-center gap-2 rounded-full border border-current/30 px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:bg-accent aria-pressed:text-on-accent";

/** Thumbs up / down on a result; saved on the request (only its owner can write it). */
export function FeedbackThumbs({ requestId }: { requestId: string }) {
  const t = useTranslations("Check.feedback");
  const [saved, setSaved] = useState<Feedback | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function choose(feedback: Feedback) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch(`/api/requests/${requestId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedback }),
      });
      if (response.ok) setSaved(feedback);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-semibold" id={`${requestId}-feedback`}>
        {t("question")}
      </p>
      <div
        role="group"
        aria-labelledby={`${requestId}-feedback`}
        className="flex flex-wrap gap-3"
      >
        <button
          type="button"
          className={thumb}
          aria-pressed={saved === "up"}
          onClick={() => void choose("up")}
        >
          <ThumbsUp aria-hidden="true" className="size-4" />
          {t("up")}
        </button>
        <button
          type="button"
          className={thumb}
          aria-pressed={saved === "down"}
          onClick={() => void choose("down")}
        >
          <ThumbsDown aria-hidden="true" className="size-4" />
          {t("down")}
        </button>
      </div>
      <p role="status" className="text-muted min-h-5 text-sm">
        {saved ? t("thanks") : failed ? t("error") : ""}
      </p>
    </div>
  );
}
