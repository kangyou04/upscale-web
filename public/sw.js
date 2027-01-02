const SHELL_CACHE = "zw-studio-shell-v1";
const PRECACHE_URLS = [
  "/favicon.ico",
  "/assets/icon-192.png",
  "/assets/icon-512.png",
  "/assets/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.allSettled(
        PRECACHE_URLS.map((assetUrl) => cache.addAll([assetUrl]))
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("zw-studio-shell-") && key !== SHELL_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) return;
  if (url.pathname.startsWith("/models/") || url.pathname.startsWith("/vendor/")) return;
  if (/\.(onnx|wasm|bin|safetensors|ort|mp4|webm|gif|zip|map)$/i.test(url.pathname)) return;
  if (request.headers.has("range")) return;

  if (request.mode === "navigate") {
    const cacheKey = `${url.pathname}${url.search}`;
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(request);
          if (res && res.ok && (res.headers.get("content-type") || "").includes("text/html")) {
            const clone = res.clone();
            event.waitUntil(
              caches
                .open(SHELL_CACHE)
                .then((cache) => cache.put(cacheKey, clone))
                .catch(() => {})
            );
          }
          return res;
        } catch {
          return (
            (await caches.match(cacheKey, { cacheName: SHELL_CACHE })) ||
            (await caches.match(url.pathname, { cacheName: SHELL_CACHE })) ||
            (await caches.match("/", { cacheName: SHELL_CACHE })) ||
            Response.error()
          );
        }
      })()
    );
    return;
  }

  if (PRECACHE_URLS.includes(url.pathname) || url.pathname === "/assets/icon-maskable-512.png") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        const cached = await cache.match(url.pathname);
        const refreshPromise = fetch(request)
          .then((res) => {
            if (res && res.ok) {
              return cache.put(url.pathname, res.clone()).then(() => res);
            }
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(refreshPromise);
          return cached;
        }
        const fresh = await refreshPromise;
        return fresh || Response.error();
      })()
    );
    return;
  }
});
