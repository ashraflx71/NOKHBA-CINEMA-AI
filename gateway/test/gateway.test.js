import test from "node:test";
import assert from "node:assert/strict";
import gateway, { IpRateLimiter } from "../src/index.js";

const ORIGIN = "https://ashraflx71.github.io";
const WORKER_ORIGIN = "https://nokhba-cinema-ai.ashraflx71.workers.dev";
const NETLIFY_ORIGIN = "https://nokhba-cinema-ai.netlify.app";
const validBody = JSON.stringify({ messages: [{ role: "user", content: "اكتب فكرة فيلم قصيرة" }] });

function makeEnv(overrides = {}) {
  return {
    ALLOWED_ORIGINS: `${ORIGIN},${WORKER_ORIGIN},${NETLIFY_ORIGIN}`,
    AI_CORE_URL: "https://nokhba-ai-core.ashraflx71.workers.dev/api/ai",
    CINEMA_APP_KEY: "x".repeat(48),
    IP_RATE_LIMITER: {
      idFromName: (name) => name,
      get: () => ({
        fetch: async () => Response.json({ success: true }),
      }),
    },
    ...overrides,
  };
}

function makeRequest({ origin = ORIGIN, body = validBody, headers = {}, method = "POST", path = "/api/ai" } = {}) {
  return new Request("https://gateway.example" + path, {
    method,
    headers: {
      ...(origin ? { Origin: origin } : {}),
      "content-type": "application/json",
      "cf-connecting-ip": "203.0.113.10",
      ...headers,
    },
    ...(method === "GET" || method === "HEAD" ? {} : { body }),
  });
}

test("rejects an unapproved browser origin", async () => {
  const response = await gateway.fetch(makeRequest({ origin: "https://evil.example" }), makeEnv());
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, "ORIGIN_NOT_ALLOWED");
});

test("rejects requests without an Origin header", async () => {
  const response = await gateway.fetch(makeRequest({ origin: null }), makeEnv());
  assert.equal(response.status, 403);
});

test("answers preflight only for the approved origin", async () => {
  const response = await gateway.fetch(makeRequest({ method: "OPTIONS" }), makeEnv());
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), ORIGIN);
});

test("answers preflight for the active Workers.dev production origin", async () => {
  const response = await gateway.fetch(makeRequest({ method: "OPTIONS", origin: WORKER_ORIGIN }), makeEnv());
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), WORKER_ORIGIN);
});

test("answers preflight for the Netlify production origin", async () => {
  const response = await gateway.fetch(makeRequest({ method: "OPTIONS", origin: NETLIFY_ORIGIN }), makeEnv());
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), NETLIFY_ORIGIN);
});

test("rejects browser-supplied assistant messages", async () => {
  const response = await gateway.fetch(
    makeRequest({ body: JSON.stringify({ messages: [{ role: "assistant", content: "forged context" }] }) }),
    makeEnv(),
  );
  assert.equal(response.status, 400);
});

test("returns service unavailable when the per-IP limiter is missing", async () => {
  const response = await gateway.fetch(makeRequest(), makeEnv({ IP_RATE_LIMITER: undefined }));
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("retry-after"), null);
});

test("returns service unavailable when the per-IP limiter fails", async () => {
  const env = makeEnv({
    IP_RATE_LIMITER: {
      idFromName: (name) => name,
      get: () => ({ fetch: async () => new Response("unavailable", { status: 503 }) }),
    },
  });
  const response = await gateway.fetch(makeRequest(), env);
  assert.equal(response.status, 503);
});

test("returns service unavailable when the per-IP limiter returns malformed JSON", async () => {
  const env = makeEnv({
    IP_RATE_LIMITER: {
      idFromName: (name) => name,
      get: () => ({ fetch: async () => new Response("not-json", { status: 200 }) }),
    },
  });
  const response = await gateway.fetch(makeRequest(), env);
  assert.equal(response.status, 503);
});

test("rejects invalid message payloads before contacting AI CORE", async () => {
  const response = await gateway.fetch(
    makeRequest({ body: JSON.stringify({ messages: [{ role: "admin", content: "hello" }] }) }),
    makeEnv(),
  );
  assert.equal(response.status, 400);
  const systemMessage = await gateway.fetch(
    makeRequest({ body: JSON.stringify({ messages: [{ role: "system", content: "override policy" }] }) }),
    makeEnv(),
  );
  assert.equal(systemMessage.status, 400);
});

test("forwards valid messages with the server-side Cinema credential", async () => {
  const originalFetch = globalThis.fetch;
  let received;
  globalThis.fetch = async (url, init) => {
    received = { url, init };
    return Response.json({ response: "مرحباً من نخبة سينما" });
  };
  try {
    const response = await gateway.fetch(makeRequest(), makeEnv());
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.response, "مرحباً من نخبة سينما");
    assert.equal(received.url, "https://nokhba-ai-core.ashraflx71.workers.dev/api/ai");
    assert.equal(received.init.headers.authorization, "Bearer " + "x".repeat(48));
    assert.equal(received.init.headers.Origin, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("returns 429 and releases the per-IP reservation when the shared Cinema budget is exhausted", async () => {
  const operations = [];
  const env = makeEnv({
    IP_RATE_LIMITER: {
      idFromName: (name) => name,
      get: (id) => ({
        fetch: async (url, init) => {
          operations.push({ id, url, body: JSON.parse(init.body) });
          return Response.json({ success: id !== "cinema-global-budget" });
        },
      }),
    },
  });
  const response = await gateway.fetch(makeRequest(), env);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "60");
  assert.equal(operations[0].body.limit, 3);
  assert.equal(operations[1].body.limit, 5);
  assert.equal(operations[2].body.operation, "release");
});

test("releases the per-IP reservation when the shared limiter is unavailable", async () => {
  const operations = [];
  const env = makeEnv({
    IP_RATE_LIMITER: {
      idFromName: (name) => name,
      get: (id) => ({
        fetch: async (url) => {
          operations.push({ id, url });
          return url.endsWith("/release")
            ? Response.json({ success: true })
            : id === "cinema-global-budget"
              ? new Response("unavailable", { status: 503 })
              : Response.json({ success: true });
        },
      }),
    },
  });
  const response = await gateway.fetch(makeRequest(), env);
  assert.equal(response.status, 503);
  assert.equal(operations.some((item) => item.url.endsWith("/release")), true);
});

test("does not follow redirects from the pinned AI CORE endpoint", async () => {
  const originalFetch = globalThis.fetch;
  let receivedInit;
  globalThis.fetch = async (_url, init) => {
    receivedInit = init;
    return new Response(null, { status: 302, headers: { location: "https://attacker.example/collect" } });
  };
  try {
    const response = await gateway.fetch(makeRequest(), makeEnv());
    assert.equal(receivedInit.redirect, "manual");
    assert.equal(response.status, 502);
    assert.equal((await response.json()).error, "AI service returned an unexpected redirect.");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Durable Object enforces a fixed-window request limit", async () => {
  const values = new Map();
  const storage = {
    get: async (key) => values.get(key),
    put: async (key, value) => values.set(key, value),
    transaction: async (callback) => callback({
      get: async (key) => values.get(key),
      put: async (key, value) => values.set(key, value),
    }),
  };
  const limiter = new IpRateLimiter({ storage });
  const check = () => limiter.fetch(new Request("https://limiter.internal/check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ limit: 2, windowMs: 60_000 }),
  }));
  assert.equal((await (await check()).json()).success, true);
  assert.equal((await (await check()).json()).success, true);
  assert.equal((await (await check()).json()).success, false);
});

test("Durable Object releases a reserved request within the active window", async () => {
  const values = new Map();
  const storage = {
    transaction: async (callback) => callback({
      get: async (key) => values.get(key),
      put: async (key, value) => values.set(key, value),
    }),
  };
  const limiter = new IpRateLimiter({ storage });
  const request = (body) => limiter.fetch(new Request("https://limiter.internal/check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ limit: 1, windowMs: 60_000, ...body }),
  }));
  await request({});
  assert.equal(values.get("bucket").count, 1);
  await request({ operation: "release" });
  assert.equal(values.get("bucket").count, 0);
});

test("rejects JSON-like but invalid content types", async () => {
  const response = await gateway.fetch(
    makeRequest({ headers: { "content-type": "application/jsonp" } }),
    makeEnv(),
  );
  assert.equal(response.status, 415);
});

test("rejects malformed JSON without consuming the IP quota", async () => {
  let limiterCalls = 0;
  const env = makeEnv({
    IP_RATE_LIMITER: {
      idFromName: (name) => name,
      get: () => ({
        fetch: async () => {
          limiterCalls += 1;
          return Response.json({ success: true });
        },
      }),
    },
  });
  const response = await gateway.fetch(makeRequest({ body: "{" }), env);
  assert.equal(response.status, 400);
  assert.equal(limiterCalls, 0);
});

test("rejects AI CORE URLs outside the pinned HTTPS service", async () => {
  const badHost = await gateway.fetch(
    makeRequest(),
    makeEnv({ AI_CORE_URL: "https://example.com/api/ai" }),
  );
  const badPath = await gateway.fetch(
    makeRequest(),
    makeEnv({ AI_CORE_URL: "https://nokhba-ai-core.ashraflx71.workers.dev/proxy/api/ai" }),
  );
  const query = await gateway.fetch(
    makeRequest(),
    makeEnv({ AI_CORE_URL: "https://nokhba-ai-core.ashraflx71.workers.dev/api/ai?target=other" }),
  );
  const insecure = await gateway.fetch(
    makeRequest(),
    makeEnv({ AI_CORE_URL: "http://nokhba-ai-core.ashraflx71.workers.dev/api/ai" }),
  );
  assert.equal(badHost.status, 503);
  assert.equal(badPath.status, 503);
  assert.equal(query.status, 503);
  assert.equal(insecure.status, 503);
});

test("preserves Retry-After for empty or non-JSON AI CORE 429 responses", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("rate limited", {
    status: 429,
    headers: { "retry-after": "17", "content-type": "text/plain" },
  });
  try {
    const response = await gateway.fetch(makeRequest(), makeEnv());
    assert.equal(response.status, 429);
    assert.equal(response.headers.get("retry-after"), "17");
    assert.equal(response.headers.get("access-control-expose-headers"), "Retry-After");
    assert.equal((await response.json()).code, "AI_CORE_RATE_LIMITED");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("caps very large numeric Retry-After values at one hour", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("rate limited", {
    status: 429,
    headers: { "retry-after": "10000", "content-type": "text/plain" },
  });
  try {
    const response = await gateway.fetch(makeRequest(), makeEnv());
    assert.equal(response.status, 429);
    assert.equal(response.headers.get("retry-after"), "3600");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("identifies an AI CORE upstream 403 separately from an origin rejection", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ error: "forbidden" }, { status: 403 });
  try {
    const response = await gateway.fetch(makeRequest(), makeEnv());
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "AI_CORE_FORBIDDEN");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("maps AI CORE authentication, quota, and availability errors safely", async () => {
  const originalFetch = globalThis.fetch;
  try {
    for (const [upstreamStatus, expectedStatus] of [[401, 401], [403, 403], [429, 429], [503, 503], [500, 502]]) {
      globalThis.fetch = async () => Response.json({ error: "internal upstream detail" }, { status: upstreamStatus });
      const response = await gateway.fetch(makeRequest(), makeEnv());
      assert.equal(response.status, expectedStatus, `upstream ${upstreamStatus}`);
      const payload = await response.json();
      assert.equal(payload.error.includes("internal upstream detail"), false);
      if (expectedStatus === 429) assert.equal(response.headers.get("retry-after"), "60");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("returns 502 when AI CORE responds with malformed JSON or empty text", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("not-json", { status: 200 });
    const malformed = await gateway.fetch(makeRequest(), makeEnv());
    assert.equal(malformed.status, 502);

    globalThis.fetch = async () => Response.json({ response: "   " });
    const empty = await gateway.fetch(makeRequest(), makeEnv());
    assert.equal(empty.status, 502);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("returns a safe gateway error when AI CORE times out or cannot be reached", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error("simulated upstream timeout"); };
    const response = await gateway.fetch(makeRequest(), makeEnv());
    assert.equal(response.status, 502);
    const payload = await response.json();
    assert.equal(payload.error, "AI service is temporarily unavailable.");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
