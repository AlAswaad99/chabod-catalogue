/* Chabod Catalogue service worker.
 *
 * Goal: songs open on a weak or missing connection.
 *  • App files (/_next/static, fonts, icon): cache-first; they're versioned.
 *  • Catalogue and song pages: network-first with a short timeout, falling
 *    back to the copy saved on the last visit.
 *  • A song never opened before, while offline: redirect to /offline?song=…,
 *    which renders it from the catalogue saved by OfflineSync.
 * Admin pages, API routes and anything non-GET always go to the network.
 */
const VERSION = "v2"; // bump to refresh cached app files (e.g. the icon)
const STATIC_CACHE = `chabod-static-${VERSION}`;
const PAGE_CACHE = `chabod-pages-${VERSION}`;
const NETWORK_TIMEOUT_MS = 6000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      // The offline page and the files it needs to run.
      try {
        const res = await fetch("/offline", { credentials: "same-origin" });
        if (res.ok) {
          const html = await res.clone().text();
          await cache.put("/offline", res);
          const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s)]+/g) || [])];
          await Promise.all(assets.map((a) => cache.add(a).catch(() => {})));
        }
        await cache.add("/icon.svg").catch(() => {});
      } catch {
        // Installing while offline: it will retry on the next visit.
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE, "chabod-offline-data"]);
      for (const key of await caches.keys()) {
        if (key.startsWith("chabod-") && !keep.has(key)) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

const isReadingPage = (url) => url.pathname === "/catalogue" || url.pathname.startsWith("/songs/");

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Versioned app files: cache-first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg") {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) cache.put(request, res.clone());
        return res;
      }),
    );
    return;
  }

  if (request.mode !== "navigate") return;

  // The offline page itself: always the saved copy (it has no server data).
  if (url.pathname === "/offline") {
    event.respondWith(caches.match("/offline").then((hit) => hit || fetch(request)));
    return;
  }

  if (!isReadingPage(url)) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(PAGE_CACHE);
      const key = url.pathname; // one saved copy per page, whatever the ?q=
      try {
        const res = await withTimeout(fetch(request), NETWORK_TIMEOUT_MS);
        // Only keep real pages (not a redirect to /login).
        if (res.ok && !res.redirected) cache.put(key, res.clone());
        return res;
      } catch {
        const hit = await cache.match(key);
        if (hit) return hit;
        const song = url.pathname.match(/^\/songs\/([^/]+)/);
        return Response.redirect(song ? `/offline?song=${song[1]}` : "/offline", 302);
      }
    })(),
  );
});
