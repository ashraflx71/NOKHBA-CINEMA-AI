"use strict";

const CACHE_PREFIX = "nokhba-cinema";
const CACHE_VERSION = "v1.0.8";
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
  "./request-ad.html",
  "./studio.html",
  "./science-fiction.html",
  "./nature.html",
  "./style.css",
  "./app.js",
  "./i18n.js",
  "./pwa.js",
  "./production/auto-production-router.mjs",
  "./production/studio-router-ui.mjs",
  "./production/studio-script-button.js",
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

  // Prefer the current network asset so a deployment cannot remain hidden
  // behind an older cache entry. Keep the cached copy as an offline fallback.
  const cachePromise = caches.open(STATIC_CACHE);
  const networkPromise = fetch(request);
  event.respondWith((async () => {
    const cache = await cachePromise;
    try {
      const response = await networkPromise;
      if (response && response.ok && response.type === "basic") {
        await cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch {
      const cached = await cache.match(request);
      return cached || Response.error();
    }
  })());
});
