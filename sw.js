/* Neaara Service Worker: network-first, cache fallback.
   Notun deploy hole auto update; purono cache nijei muche jay. */
const VERSION = "neaara-v3-top5-7";
const CACHE = "neaara-cache-" + VERSION;
const CORE = [
  "./", "index.html", "manifest.webmanifest", "header-logo-dark.png",
  "css/style.css", "css/cma-community-design.css",
  "js/theme.js", "js/neaara-install.js", "js/neaara-lang.js",
  "js/neaara-config.js", "js/account.js", "js/points.js",
  "js/neaara-router.js", "js/neaara-push.js", "js/neaara-top5.js",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0"
];
const NETWORK_TIMEOUT = 3500;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all(CORE.map((u) =>
        fetch(u, { mode: u.startsWith("http") ? "no-cors" : "same-origin", cache: "reload" })
          .then((r) => { if (r && (r.ok || r.type === "opaque")) return c.put(u, r); })
          .catch(() => {})
      ))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.endsWith("supabase.co")) return;
  if (/youtube|googlevideo|ytimg/.test(url.hostname)) return;
  if (url.pathname.startsWith("/downloads/") || url.pathname === "/version.json" || url.pathname === "/sw.js") return;
  if (url.pathname.startsWith("/api/")) return;

  const isFont = /fonts\.(googleapis|gstatic)\.com/.test(url.hostname);
  const isCDN = url.hostname === "cdn.jsdelivr.net";
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !isFont && !isCDN) return;

  if (isFont || isCDN) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((r) => {
        const copy = r.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return r;
      }))
    );
    return;
  }

  const isNav = req.mode === "navigate";
  const isHome = isNav && /\/(index\.html)?$/.test(url.pathname);
  const key = isHome ? "index.html" : req;

  const fromNetwork = fetch(req, { cache: "no-cache" }).then((r) => {
    if (r && r.ok) {
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(key, copy));
    }
    return r;
  });
  const fromCache = () =>
    caches.match(key, { ignoreSearch: false }).then((hit) =>
      hit || caches.match(req, { ignoreSearch: true })
    );

  e.respondWith(
    new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        fromCache().then((hit) => {
          if (hit && !settled) {
            settled = true;
            resolve(hit);
            fromNetwork.then((r) => { if (r && r.ok) notifyUpdated(); }).catch(() => {});
          }
        });
      }, NETWORK_TIMEOUT);
      fromNetwork.then((r) => {
        clearTimeout(timer);
        if (!settled) { settled = true; resolve(r); }
      }).catch(() => {
        clearTimeout(timer);
        if (settled) return;
        fromCache().then((hit) => {
          settled = true;
          resolve(hit || new Response("Offline", { status: 503 }));
        });
      });
    })
  );
});

function notifyUpdated() {
  self.clients.matchAll({ type: "window" }).then((list) =>
    list.forEach((c) => c.postMessage({ type: "NEAARA_UPDATED" }))
  );
}

self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
  if (e.data && e.data.type === "CLEAR_CACHE") {
    e.waitUntil(
      caches.keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .then(() => self.clients.matchAll({ type: "window" }))
        .then((list) => list.forEach((c) => c.postMessage({ type: "NEAARA_CACHE_CLEARED" })))
    );
  }
});
