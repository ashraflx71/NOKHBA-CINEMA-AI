"use strict";

const CACHE_PREFIX = "nokhba-cinema";
const CACHE_VERSION = "v1.1.3";
const STATIC_CACHE = `${CACHE_PREFIX}-static-${CACHE_VERSION}`;
const PAGE_CACHE = `${CACHE_PREFIX}-pages-${CACHE_VERSION}`;

const APP_SHELL = [
  "./",
  "./index.html",
  "./licensed-library.html",
  "./library/catalog.json",
  "./assets/nokhba-action-hero.svg",
  "./assets/categories/foreign-films.svg",
  "./assets/categories/arabic-cinema.svg",
  "./assets/categories/turkish-series.svg",
  "./assets/categories/universe.svg",
  "./assets/categories/kids-world.svg",
  "./assets/categories/theatre.svg",
  "./assets/categories/true-stories.svg",
  "./about.html",
  "./gallery.html",
  "./islamic-heritage.html",
  "./movies.html",
  "./videos.html",
  "./create-video.html",
  "./request-ad.html",
  "./studio.html",
  "./science-fiction.html",
  "./nature.html",
  "./style.css",
  "./app.js",
  "./i18n.js",
  "./pwa.js",
  "./cinema-player-bridge.mjs",
  "./license-policy.mjs",
  "./manifest.json",
  "./film-strip-logo.svg",
  "./icons/nokhba-cinema.svg"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith(CACHE_PREFIX + "-") && key !== STATIC_CACHE && key !== PAGE_CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Stream video and byte-range requests directly; never place large media
  // files or partial responses in the static application cache.
  if (url.pathname.includes("/media/") || request.headers?.has?.("range")) {
    event.respondWith(fetch(request));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(async response => {
          if (response && response.ok) {
            const copy = response.clone();
            void caches.open(PAGE_CACHE).then(cache => cache.put(request, copy)).catch(() => {});
          }

          if (response && response.status >= 500) {
            const pageCache = await caches.open(PAGE_CACHE);
            const staticCache = await caches.open(STATIC_CACHE);
            const cachedPage = await pageCache.match(request);
            return cachedPage || await staticCache.match(request) ||
              await staticCache.match("./index.html") || response;
          }

          return response;
        })
        .catch(async () => {
          const pageCache = await caches.open(PAGE_CACHE);
          const staticCache = await caches.open(STATIC_CACHE);
          const cachedPage = await pageCache.match(request);
          return cachedPage || await staticCache.match(request) ||
            await staticCache.match("./index.html") || Response.error();
        })
    );
    return;
  }

  // Start refresh and register its lifetime synchronously while the fetch
  // event is dispatching. Cache writes are best-effort and never replace a
  // successful network response with an error.
  const cachePromise = caches.open(STATIC_CACHE);
  const networkPromise = fetch(request);
  event.waitUntil(Promise.all([cachePromise, networkPromise]).then(async ([cache, response]) => {
    if (response && response.ok && response.type === "basic") {
      await cache.put(request, response.clone()).catch(() => {});
    }
  }).catch(() => {}));

  event.respondWith((async () => {
    const cache = await cachePromise;
    // Query strings can identify a new asset version. Never satisfy a
    // versioned request with an older cache entry that has a different URL.
    const cached = await cache.match(request);
    if (cached) return cached;

    try {
      // Reuse the already-started request when no cached copy is available.
      return await networkPromise;
    } catch {
      return Response.error();
    }
  })());
});
