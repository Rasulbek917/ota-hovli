// O'rnatilgan o'yin internetsiz ham ochilsin: avval tarmoqdan olinadi (yangilanish darrov keladi),
// ulanib bo'lmasa oxirgi saqlangan nusxa beriladi. AI va do'st bilan aloqa so'rovlariga tegmaydi.
const CACHE = "ota-hovli";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.status === 200) cache.put(e.request, res.clone()).catch(() => {});
      return res;
    } catch (error) {
      const saved = await cache.match(e.request, { ignoreSearch: e.request.mode === "navigate" });
      if (saved) return saved;
      throw error;
    }
  })());
});
