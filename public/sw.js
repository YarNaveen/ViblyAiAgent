/*
 * Vibly service worker. Deliberately small and safe:
 *  - Never touches /api/ (your data is always fetched live, never served from a cache).
 *  - Pages are always loaded from the network; only when there is no connection at all does it
 *    show the offline screen. Signed-in pages are never stored, so nothing stale or private is kept.
 *  - Caches only the app's built files (/_next/static, which have unique names per deploy) and icons,
 *    so the app opens faster. Old caches are removed when this file changes.
 */
const VERSION = "vibly-v1";
const CACHE = `${VERSION}-static`;
const BASE = self.location.pathname.replace(/\/sw\.js$/, "");
const OFFLINE = `${BASE}/offline.html`;
const MAX_ENTRIES = 250;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, `${BASE}/icons/icon-192.png`])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

async function trim() {
  const c = await caches.open(CACHE);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_ENTRIES; i++) await c.delete(keys[i]);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith(`${BASE}/api/`)) return;

  // Pages: always the network; the offline screen only when there is no connection.
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const preload = await event.preloadResponse;
        return preload || (await fetch(req));
      } catch {
        return (await caches.match(OFFLINE)) || new Response("You're offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
      }
    })());
    return;
  }

  // Built files and icons never change under the same name: serve from cache, fill it on first use.
  if (url.pathname.startsWith(`${BASE}/_next/static/`) || url.pathname.startsWith(`${BASE}/icons/`)) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === "basic") {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)).then(trim));
      }
      return res;
    })());
  }
  // Everything else: the browser's normal behaviour.
});
