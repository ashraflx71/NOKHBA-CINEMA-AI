import { before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
let cacheVersion;
let STATIC_CACHE;
let PAGE_CACHE;
before(() => {
  cacheVersion = source.match(/const CACHE_VERSION = ["\\x27]([^"\\x27]+)["\\x27]/)?.[1];
  assert.ok(cacheVersion, "service worker cache version must be declared");
  STATIC_CACHE = `nokhba-cinema-static-${cacheVersion}`;
  PAGE_CACHE = `nokhba-cinema-pages-${cacheVersion}`;
});
const ORIGIN = "https://site.test";

async function assertFetchResponse({ networkResponse, seeded, mode, url, expectedBody, expectedStatus = 200 }) {
  const dispatch = makeHarness({ networkResponse, seeded });
  const response = await dispatch({ method: "GET", mode, url });
  assert.equal(response.status, expectedStatus);
  assert.equal(await response.text(), expectedBody);
}

function makeHarness({ networkResponse, networkPromise, networkError, seeded = [] } = {}) {
  const listeners = new Map();
  const store = new Map();
  const keyOf = key => typeof key === "string" ? key : key.url;

  for (const [cacheName, key, response] of seeded) {
    if (!store.has(cacheName)) store.set(cacheName, new Map());
    store.get(cacheName).set(keyOf(key), response);
  }

  const caches = {
    open: async name => {
      if (!store.has(name)) store.set(name, new Map());
      const entries = store.get(name);
      return {
        match: async (key, options = {}) => {
          const exact = entries.get(keyOf(key));
          if (exact || !options.ignoreSearch) return exact;
          const target = new URL(keyOf(key));
          for (const [storedKey, response] of entries) {
            const stored = new URL(storedKey);
            if (stored.origin === target.origin && stored.pathname === target.pathname) return response;
          }
          return undefined;
        },
        put: async (key, response) => entries.set(keyOf(key), response),
        addAll: async () => {},
      };
    },
    keys: async () => [...store.keys()],
    delete: async name => store.delete(name),
  };

  const self = {
    location: { origin: ORIGIN },
    addEventListener: (name, callback) => listeners.set(name, callback),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };

  vm.runInNewContext(source, {
    self,
    caches,
    URL,
    Response,
    Promise,
    fetch: async () => {
      if (networkError) throw networkError;
      return networkPromise ?? networkResponse;
    },
  }, { filename: "sw.js" });

  const dispatch = request => {
    let responsePromise;
    let waitUntilCalls = 0;
    listeners.get("fetch")({
      request,
      respondWith: promise => { responsePromise = promise; },
      waitUntil: promise => { waitUntilCalls += 1; Promise.resolve(promise).catch(() => {}); },
    });
    assert.ok(responsePromise, "service worker should handle same-origin GET");
    dispatch.lastWaitUntilCalls = waitUntilCalls;
    return responsePromise;
  };
  dispatch.lastWaitUntilCalls = 0;
  return dispatch;
}

test("navigation uses the cached page when the server returns 5xx", async () => {
  await assertFetchResponse({
    networkResponse: new Response("server error", { status: 503 }),
    seeded: [[PAGE_CACHE, ORIGIN + "/studio.html", new Response("cached studio")]],
    mode: "navigate",
    url: ORIGIN + "/studio.html",
    expectedBody: "cached studio",
  });
});

test("static assets use the cached copy when the server returns 5xx", async () => {
  await assertFetchResponse({
    networkResponse: new Response("upstream error", { status: 502 }),
    seeded: [[STATIC_CACHE, ORIGIN + "/style.css", new Response("cached stylesheet")]],
    mode: "cors",
    url: ORIGIN + "/style.css",
    expectedBody: "cached stylesheet",
  });
});

test("navigation continues to serve a healthy network response", async () => {
  await assertFetchResponse({
    networkResponse: new Response("fresh page", { status: 200 }),
    mode: "navigate",
    url: ORIGIN + "/studio.html",
    expectedBody: "fresh page",
  });
});

test("cached static assets return before a delayed background refresh completes", async () => {
  let releaseNetwork;
  let networkSettled = false;
  const networkPromise = new Promise(resolve => { releaseNetwork = resolve; });
  networkPromise.then(() => { networkSettled = true; });
  const dispatch = makeHarness({
    networkPromise,
    seeded: [[STATIC_CACHE, ORIGIN + "/style.css", new Response("cached stylesheet")]],
  });
  const responsePromise = dispatch({
    method: "GET",
    mode: "cors",
    url: ORIGIN + "/style.css",
  });

  try {
    assert.equal(dispatch.lastWaitUntilCalls, 1, "background refresh must extend the event before it returns");

    const result = await Promise.race([
      responsePromise.then(response => ({ response })),
      new Promise(resolve => setImmediate(() => resolve({ response: null }))),
    ]);
    assert.ok(result.response, "cached response must be delivered while the network refresh is still pending");
    assert.equal(networkSettled, false, "network refresh must still be pending when the cached response is delivered");
    assert.equal(result.response.status, 200);
    assert.equal(await result.response.text(), "cached stylesheet");
  } finally {
    releaseNetwork(new Response("fresh stylesheet", { status: 200 }));
  }
});

test("a versioned asset never falls back to a cached asset with a different query string", async () => {
  await assertFetchResponse({
    networkResponse: new Response("fresh version 2", { status: 200 }),
    seeded: [[STATIC_CACHE, ORIGIN + "/app.js?v=1", new Response("stale version 1")]],
    mode: "cors",
    url: ORIGIN + "/app.js?v=2",
    expectedBody: "fresh version 2",
  });
});

test("a healthy network asset is returned when no cached copy exists", async () => {
  await assertFetchResponse({
    networkResponse: new Response("fresh script", { status: 200 }),
    mode: "cors",
    url: ORIGIN + "/app.js",
    expectedBody: "fresh script",
  });
});


test("the original action hero artwork is included in the offline app shell", () => {
  const appShell = source.match(/const APP_SHELL = \[([\s\S]*?)\n\];/)?.[1];
  assert.ok(appShell, "service worker app shell must be declared");
  assert.match(appShell, /["']\.\/assets\/nokhba-action-hero\.svg["']/,
    "homepage action artwork must be precached for offline use");
});
