/* Kill switch for the OLD Taoleia service worker.
 *
 * The previous app registered /service-worker.js and cached pages and data
 * ("taoleia-cache-v3", "taoleia-static-v3", "taoleia-dynamic-v3"). Browsers
 * re-check this URL on every visit, so phones that still run the old worker
 * download this file instead: it deletes every old cache, unregisters itself
 * and reloads open tabs, which then load the new app (served by /sw.js).
 * Keep this file in place for a few months, until old installs have visited.
 */
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      // Only the new app's caches survive ("taoleia-v3-static", "taoleia-v3-pages", ...).
      await Promise.all(keys.filter((k) => !/^taoleia-v\d+-/.test(k)).map((k) => caches.delete(k)));
      await self.registration.unregister();
      const tabs = await self.clients.matchAll({ type: "window" });
      for (const tab of tabs) tab.navigate(tab.url);
    })(),
  );
});
