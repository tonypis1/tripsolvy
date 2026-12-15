"use client";

import { useEffect } from "react";

let opened = false;

/** True once this document has opened a route under src/app/[locale]/(clerk). */
export function clerkRoutesOpened(): boolean {
  return opened;
}

/** Rendered by the (clerk) layout; the language switcher reads the flag. */
export function ClerkMarker() {
  useEffect(() => {
    opened = true;
  }, []);
  return null;
}
