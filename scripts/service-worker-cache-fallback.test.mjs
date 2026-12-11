import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const source = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const STATIC_CACHE = "nokhba-cinema-static-v1.0.5";
const PAGE_CACHE = "nokhba-cinema-pages-v1.0.5";
const ORIGIN = "https://site.test";
function makeHarness({ networkResponse, networkError, seeded = [] } = {}) {
  const listeners = new Map(), store = new Map();
  const keyOf = key => typeof key === "string" ? key : key.url;
  for (const [name, key, response] of seeded) {
    if (!store.has(name)) store.set(name, new Map());
    store.get(name).set(keyOf(key), response);
  }
  const caches = {
    open: async name => {
      if (!store.has(name)) store.set(name, new Map());
      const entries = store.get(name);
      return { match: async key => entries.get(keyOf(key)), put: async (key, response) => entries.set(keyOf(key), response), addAll: async () => {} };
    },
    keys: async () => [...store.keys()], delete: async name => store.delete(name),
  };
  const self = { location: { origin: ORIGIN }, addEventListener: (name, fn) => listeners.set(name, fn), skipWaiting: async () => {}, clients: { claim: async () => {} } };
  vm.runInNewContext(source, { self, caches, URL, Response, Promise, fetch: async () => { if (networkError) throw networkError; return networkResponse; } }, { filename: "sw.js" });
  return async request => {
    let pending;
    listeners.get("fetch")({ request, respondWith: promise => { pending = promise; }, waitUntil: () => {} });
    assert.ok(pending, "service worker should handle same-origin GET");
    return pending;
  };
}
test("navigation uses cached page when server returns 5xx", async () => {
  const dispatch = makeHarness({ networkResponse: new Response("server error", { status: 503 }), seeded: [[PAGE_CACHE, ORIGIN + "/studio.html", new Response("cached studio")]] });
  const response = await dispatch({ method: "GET", mode: "navigate", url: ORIGIN + "/studio.html" });
  assert.equal(response.status, 200); assert.equal(await response.text(), "cached studio");
});
test("static asset uses cached copy when server returns 5xx", async () => {
  const dispatch = makeHarness({ networkResponse: new Response("upstream error", { status: 502 }), seeded: [[STATIC_CACHE, ORIGIN + "/style.css", new Response("cached stylesheet")]] });
  const response = await dispatch({ method: "GET", mode: "cors", url: ORIGIN + "/style.css" });
  assert.equal(response.status, 200); assert.equal(await response.text(), "cached stylesheet");
});
test("navigation continues to serve healthy network response", async () => {
  const dispatch = makeHarness({ networkResponse: new Response("fresh page", { status: 200 }) });
  const response = await dispatch({ method: "GET", mode: "navigate", url: ORIGIN + "/studio.html" });
  assert.equal(response.status, 200); assert.equal(await response.text(), "fresh page");
});
