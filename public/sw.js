// The app's service worker (Task 19). Hand-written on purpose: it caches only the two
// offline pages and static build assets, never an API response or a signed-in page.
// - navigations go to the network; when it fails, the offline page of the URL's locale;
// - /_next/static, /icons and /images are cache-first (fingerprinted or immutable);
// - everything else (API, RSC payloads, HTML) is not touched: the browser fetches it.
// Bump VERSION to drop the old caches on the next activation.
const VERSION = "v1";
const PAGES = `ts-offline-${VERSION}`;
const STATIC = `ts-static-${VERSION}`;
const LOCALES = ["en", "it"];
const DEFAULT_LOCALE = "en";
const STATIC_PREFIXES = ["/_next/static/", "/icons/", "/images/"];

const offlineUrl = (locale) => `/${locale}/offline`;

async function precacheOfflinePages() {
  const pages = await caches.open(PAGES);
  const assets = await caches.open(STATIC);
  for (const locale of LOCALES) {
    // No cookies: the offline page is public and static, so nothing personal is kept.
    const response = await fetch(offlineUrl(locale), {
      credentials: "omit",
      cache: "reload",
    });
    if (!response.ok) {
      throw new Error(`offline page ${locale}: ${response.status}`);
    }
    const html = await response.clone().text();
    await pages.put(offlineUrl(locale), response);
    // The scripts, styles and fonts the offline page needs to render.
    const urls = new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) ?? []);
    await Promise.all(
      [...urls].map(async (url) => {
        try {
          const asset = await fetch(url, { credentials: "omit" });
          if (asset.ok) await assets.put(url, asset);
        } catch {
          // A missing asset only makes the offline page plainer.
        }
      }),
    );
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(precacheOfflinePages().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, STATIC]);
      for (const key of await caches.keys()) {
        if (!keep.has(key)) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

function localeOf(pathname) {
  const first = pathname.split("/")[1];
  return LOCALES.includes(first) ? first : DEFAULT_LOCALE;
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkOrOffline(request, url) {
  try {
    return await fetch(request);
  } catch {
    const page = await caches.match(offlineUrl(localeOf(url.pathname)), {
      cacheName: PAGES,
    });
    return page ?? Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(networkOrOffline(request, url));
  }
});
