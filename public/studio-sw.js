/* The precache contains only build assets and empty application shells. */
try {
  if (!new URL(self.location.href).searchParams.has("dev"))
    importScripts("/precache.js");
} catch {}
const version = self.STUDIO_BUILD;
const cacheName = "print-studio-" + version;
const pages = [
  "/dashboard",
  "/aadhaar",
  "/passport",
  "/history",
  "/settings",
  "/login",
];
if (version) {
  // Keep the installed offline shell after the final demo tab closes.
  self.addEventListener("message", (event) => {
    if (event.data === "CLIENT_CLOSED") event.stopImmediatePropagation();
    if (event.data === "CACHE_SIGNED_IN_SHELLS") {
      event.waitUntil(
        (async () => {
          const cache = await caches.open(cacheName);
          await Promise.all(
            pages.map(async (path) => {
              if (await cache.match(path)) return;
              const response = await fetch(path, { cache: "reload" });
              if (response.ok && !response.redirected)
                await cache.put(path, response);
            }),
          );
        })().catch(() => {}),
      );
    }
  });
  self.addEventListener("install", (event) =>
    event.waitUntil(
      (async () => {
        const cache = await caches.open(cacheName);
        await cache.addAll(self.STUDIO_FILES);
        await Promise.all(
          pages.map(async (path) => {
            const r = await fetch(path, { cache: "reload" });
            if (r.ok && !r.redirected) await cache.put(path, r);
          }),
        );
        await self.skipWaiting();
      })(),
    ),
  );
  self.addEventListener("activate", (event) =>
    event.waitUntil(
      (async () => {
        for (const k of await caches.keys())
          if (k.startsWith("print-studio-") && k !== cacheName)
            await caches.delete(k);
        await self.clients.claim();
      })(),
    ),
  );
  self.addEventListener("fetch", (event) => {
    const req = event.request,
      url = new URL(req.url);
    if (req.method !== "GET" || url.origin !== location.origin) return;
    if (
      req.mode === "navigate" &&
      (pages.includes(url.pathname) || url.pathname === "/")
    ) {
      event.stopImmediatePropagation();
      event.respondWith(
        fetch(req).catch(async () =>
          (await caches.open(cacheName))
            .match(url.pathname === "/" ? "/dashboard" : url.pathname)
            .then((r) => r || Response.error()),
        ),
      );
      return;
    }
    if (self.STUDIO_FILES.includes(url.pathname)) {
      event.stopImmediatePropagation();
      event.respondWith(
        caches
          .open(cacheName)
          .then(async (c) => (await c.match(url.pathname)) || fetch(req)),
      );
    }
  });
}
if (new URL(self.location.href).searchParams.get("live") !== "1")
  importScripts("/mockServiceWorker.js");
