"use strict";

const CACHE_PREFIX = "nokhba-cinema";
const CACHE_VERSION = "v1.0.5";
const STATIC_CACHE = `${CACHE_PREFIX}-static-${CACHE_VERSION}`;
const PAGE_CACHE = `${CACHE_PREFIX}-pages-${CACHE_VERSION}`;

const APP_SHELL = [
  "./",
  "./index.html",
  "./about.html",
  "./gallery.html",
  "./islamic-heritage.html",
  "./movies.html",
  "./videos.html",
  "./create-video.html",
  "./studio.html",
  "./science-fiction.html",
  "./nature.html",
  "./style.css",
  "./app.js",
  "./i18n.js",
  "./pwa.js",
  "./manifest.json",
  "./film-strip-logo.svg",
  "./icons/nokhba-cinema.svg",
  "./nokhba-cinema-hero.jpg"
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

  event.respondWith((async () => {
    const cache = await caches.open(STATIC_CACHE);
    // Prefer the exact versioned URL; fall back to the shell asset only when
    // no exact entry exists, so a refreshed query-string asset can take effect.
    const cached = await cache.match(request) || await cache.match(request, { ignoreSearch: true });

    if (cached) {
      // Return an available asset immediately. Refresh in the background and
      // keep the update alive without making page rendering wait for the network.
      event.waitUntil((async () => {
        try {
          const response = await fetch(request);
          if (response && response.ok && response.type === "basic") {
            await cache.put(request, response.clone()).catch(() => {});
          }
        } catch {
          // The cached response remains usable when the network is unavailable.
        }
      })());
      return cached;
    }

    try {
      const response = await fetch(request);
      if (response && response.ok && response.type === "basic") {
        await cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch {
      return Response.error();
    }
  })());
});
