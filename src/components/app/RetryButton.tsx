"use client";

import { Button } from "@/components/ui/Button";

/** Reloads the page: the offline page is shown at the URL the visitor wanted. */
export function RetryButton({ label }: { label: string }) {
  return <Button onClick={() => window.location.reload()}>{label}</Button>;
}
