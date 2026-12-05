/*
 * SOXL 투자 진단기 — minimal service worker.
 *
 * - Navigation requests: network first, fall back to the cached shell so the
 *   app still opens when offline.
 * - Same-origin assets: stale-while-revalidate (instant open, updated copy
 *   cached in the background).
 * - Cross-origin traffic (Supabase REST / Edge Functions, Yahoo data): never
 *   touched, so live diagnostics always hit the network.
 *
 * Every URL is built from the worker's own scope, so the same file works at
 * the site root and under a sub-path (/Stock-Investment-Diagnostic-Tool/).
 */

const CACHE_NAME = "sidiag-v5";
const SCOPE = new URL(self.registration.scope);
const scopeUrl = (path) => new URL(path, SCOPE).toString();

const SHELL = [
  "",
  "index.html",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "apple-touch-icon.png",
].map(scopeUrl);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => {
        /* a missing optional file must not block installation */
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("sidiag-") && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase etc. → pass through

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(scopeUrl("index.html"), copy));
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match(scopeUrl("index.html"))) ||
            (await cache.match(scopeUrl(""))) ||
            Response.error()
          );
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || Response.error());
      return cached || network;
    })
  );
});
