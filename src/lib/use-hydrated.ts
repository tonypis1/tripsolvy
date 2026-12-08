"use client";

import { useSyncExternalStore } from "react";

const subscribeNever = () => () => {};

/** False in the server HTML and during hydration, true right after it. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}
