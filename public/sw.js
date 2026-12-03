/* Taoleia service worker.
 * - Static assets (/_next/static, images, video, fonts): cache first, they are content-hashed or rarely change.
 * - Pages: network first, falling back to the cached page, then to /offline.
 * - API calls are never cached: answers, voice and admin data must always be live.
 */
const VERSION = "taoleia-v8"; // bump when precached assets or caching rules change
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const PRECACHE = ["/offline", "/sfondo-blur.webp", "/taoleia-rest-hd.webp?v=2", "/android-chrome-192x192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin") || url.pathname === "/partner" || url.pathname.startsWith("/partner/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          if (res.ok && !/private|no-store/i.test(res.headers.get("Cache-Control") ?? "")) caches.open(PAGES).then((c) => c.put(request, copy));
          return res;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match("/offline"))),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || /\.(png|jpe?g|svg|webp|ico|mp4|woff2?)$/.test(url.pathname)) {
    // Range requests (video seeking) bypass the cache: partial responses cannot be stored.
    if (request.headers.has("range")) return;
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok && res.status === 200) {
              const copy = res.clone();
              caches.open(STATIC).then((c) => c.put(request, copy));
            }
            return res;
          }),
      ),
    );
  }
});
