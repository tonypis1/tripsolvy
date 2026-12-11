"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { TripGroup, type TripGroupView } from "./TripGroup";

type Status = "idle" | "deleted" | "deletedAll" | "error";

/**
 * The history list: trips newest first, a delete button per item and "delete all"
 * behind a confirmation. Deletions call the API, update the list at once and refresh
 * the server data (the home counters read the same rows). A polite live region
 * announces the outcome.
 */
export function HistoryList({ groups }: { groups: TripGroupView[] }) {
  const t = useTranslations("History");
  const router = useRouter();
  const [items, setItems] = useState(groups);
  const [pending, setPending] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const emptyRef = useRef<HTMLParagraphElement>(null);

  async function remove(id: string) {
    setPending(id);
    try {
      const response = await fetch(`/api/history/${id}`, { method: "DELETE" });
      // 404: already gone (another tab), which is what the user wanted.
      if (!response.ok && response.status !== 404) throw new Error("delete");
      setItems((current) =>
        current
          .map((g) => ({ ...g, items: g.items.filter((i) => i.id !== id) }))
          .filter((g) => g.items.length > 0),
      );
      setStatus("deleted");
      router.refresh();
    } catch {
      setStatus("error");
    } finally {
      setPending(null);
    }
  }

  async function removeAll() {
    setPending("all");
    try {
      const response = await fetch("/api/history", { method: "DELETE" });
      if (!response.ok) throw new Error("delete all");
      setItems([]);
      setConfirming(false);
      setStatus("deletedAll");
      router.refresh();
      requestAnimationFrame(() => emptyRef.current?.focus());
    } catch {
      setStatus("error");
    } finally {
      setPending(null);
    }
  }

  const message =
    status === "deleted"
      ? t("deleted")
      : status === "deletedAll"
        ? t("deletedAll")
        : status === "error"
          ? t("error")
          : "";

  return (
    <div className="flex flex-col gap-8">
      <p
        role="status"
        aria-live="polite"
        className={status === "error" ? "text-danger font-semibold" : ""}
      >
        {message}
      </p>
      {items.length === 0 ? (
        <p ref={emptyRef} tabIndex={-1} className="focus-visible:outline-none">
          {t("empty")}
        </p>
      ) : (
        <>
          {items.map((group) => (
            <TripGroup
              key={group.key}
              group={group}
              pending={pending}
              onDelete={(id) => void remove(id)}
            />
          ))}
          <div className="border-surface-2 flex flex-col gap-3 border-t pt-6">
            {confirming ? (
              <div className="flex flex-col gap-3">
                <p className="font-semibold">{t("confirmDeleteAll")}</p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    onClick={() => void removeAll()}
                    disabled={pending !== null}
                  >
                    {t("confirm")}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setConfirming(false)}
                    disabled={pending !== null}
                  >
                    {t("cancel")}
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <Button
                  variant="secondary"
                  onClick={() => setConfirming(true)}
                  disabled={pending !== null}
                >
                  {t("deleteAll")}
                </Button>
              </div>
            )}
          </div>
        </>
      )}
      <p className="text-muted text-xs">{t("osm")}</p>
    </div>
  );
}
