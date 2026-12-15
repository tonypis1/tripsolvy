"use client";

import { useEffect } from "react";

/**
 * Registers the service worker (public/sw.js) once the app has loaded. Production
 * builds only: in `next dev` a worker would serve stale assets.
 */
export function RegisterSw() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => {
        // Not installable here (private mode, old browser): the app still works.
      });
  }, []);
  return null;
}
