// WireCut OS Shop-Floor Service Worker (v3)
// Caches same-origin static assets, self-hosted icon font & visited pages for offline access.
// Never intercepts cross-origin requests (Google Fonts, Supabase, etc.).
const CACHE_VERSION = "v5";
const STATIC_CACHE = `wirecut-static-${CACHE_VERSION}`;
const PAGES_CACHE = `wirecut-pages-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  "/offline",
  "/fonts/material-symbols-outlined.woff2",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/stoneplant-logo.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== PAGES_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Never intercept non-GET requests (mutations use IndexedDB offline queue)
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never intercept cross-origin requests (Google Fonts, Supabase API/WS, etc.)
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never cache API responses or auth endpoints
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/")
  ) {
    return;
  }

  // Never cache-first dev assets on localhost so live CSS/JS edits show immediately
  const isLocalDev =
    url.hostname === "localhost" || url.hostname === "127.0.0.1";

  // Same-origin static assets: Cache-First in production, Network-First in local dev
  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/maadi-logo.png";

  if (isStaticAsset) {
    if (isLocalDev && url.pathname.startsWith("/_next/static/")) {
      return;
    }
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached || Response.error());
      })
    );
    return;
  }

  // Page navigations: Network-First, fall back to cached page, then /offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (
            response &&
            response.ok &&
            !response.redirected &&
            !url.pathname.startsWith("/login")
          ) {
            const copy = response.clone();
            caches.open(PAGES_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cachedPage =
            (await caches.match(request)) ||
            (await caches.match(url.pathname));
          if (cachedPage) return cachedPage;
          const offlineFallback = await caches.match("/offline");
          return offlineFallback || new Response("Offline", { status: 503 });
        })
    );
  }
});
