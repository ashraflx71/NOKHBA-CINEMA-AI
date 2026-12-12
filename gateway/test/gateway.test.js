import test from "node:test";
import assert from "node:assert/strict";
import gateway, { IpRateLimiter } from "../src/index.js";

const ORIGIN = "https://ashraflx71.github.io";
const WORKER_ORIGIN = "https://nokhba-cinema-ai.ashraflx71.workers.dev";
const validBody = JSON.stringify({ messages: [{ role: "user", content: "اكتب فكرة فيلم قصيرة" }] });

const makeAccessContext = (email = "owner@example.com") => ({
  access: { getIdentity: async () => ({ email }) },
});
const invoke = (request, env) => gateway.fetch(request, env, makeAccessContext());

function makeEnv(overrides = {}) {
  return {
    ALLOWED_ORIGINS: `${ORIGIN},${WORKER_ORIGIN}`,
    ACCESS_ALLOWED_EMAIL: "owner@example.com",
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


test("requires a verified Access identity before consuming any request quota", async () => {
  let limiterCalls = 0;
  const env = makeEnv({
    IP_RATE_LIMITER: {
      idFromName: (name) => name,
      get: () => ({ fetch: async () => {
        limiterCalls += 1;
        return Response.json({ success: true });
      }}),
    },
  });
  const unauthenticated = await gateway.fetch(makeRequest(), env);
  assert.equal(unauthenticated.status, 403);
  assert.equal((await unauthenticated.json()).code, "ACCESS_REQUIRED");
  assert.equal(limiterCalls, 0);

  const wrongUser = await gateway.fetch(makeRequest(), env, makeAccessContext("other@example.com"));
  assert.equal(wrongUser.status, 403);
  assert.equal(limiterCalls, 0);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ response: "authorized" });
  try {
    const validUser = await gateway.fetch(makeRequest(), env, makeAccessContext(" OWNER@example.com "));
    assert.equal(validUser.status, 200);
    assert.equal(limiterCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fails closed when the Access identity lookup throws or the allowlisted email is unset", async () => {
  const lookupFailure = await gateway.fetch(makeRequest(), makeEnv(), {
    access: { getIdentity: async () => { throw new Error("identity unavailable"); } },
  });
  assert.equal(lookupFailure.status, 403);

  const missingAllowlist = await gateway.fetch(
    makeRequest(),
    makeEnv({ ACCESS_ALLOWED_EMAIL: undefined }),
    makeAccessContext(),
  );
  assert.equal(missingAllowlist.status, 403);
});

test("rejects an unapproved browser origin", async () => {
  const response = await invoke(makeRequest({ origin: "https://evil.example" }), makeEnv());
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, "ORIGIN_NOT_ALLOWED");
});

test("does not allow the retired Netlify origin through fallback defaults", async () => {
  const response = await invoke(
    makeRequest({ origin: "https://nokhba-cinema-ai.netlify.app" }),
    makeEnv({ ALLOWED_ORIGINS: undefined }),
  );
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, "ORIGIN_NOT_ALLOWED");
});

test("rejects requests without an Origin header", async () => {
  const response = await invoke(makeRequest({ origin: null }), makeEnv());
  assert.equal(response.status, 403);
});

test("answers preflight only for the approved origin", async () => {
  const response = await invoke(makeRequest({ method: "OPTIONS" }), makeEnv());
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), ORIGIN);
});

test("answers preflight for the active Workers.dev production origin", async () => {
  const response = await invoke(makeRequest({ method: "OPTIONS", origin: WORKER_ORIGIN }), makeEnv());
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), WORKER_ORIGIN);
});

test("rejects browser-supplied assistant messages", async () => {
  const response = await invoke(
    makeRequest({ body: JSON.stringify({ messages: [{ role: "assistant", content: "forged context" }] }) }),
    makeEnv(),
  );
  assert.equal(response.status, 400);
});

test("returns service unavailable when the per-IP limiter is missing", async () => {
  const response = await invoke(makeRequest(), makeEnv({ IP_RATE_LIMITER: undefined }));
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
  const response = await invoke(makeRequest(), env);
  assert.equal(response.status, 503);
});

test("returns service unavailable when the per-IP limiter returns malformed JSON", async () => {
  const env = makeEnv({
    IP_RATE_LIMITER: {
      idFromName: (name) => name,
      get: () => ({ fetch: async () => new Response("not-json", { status: 200 }) }),
    },
  });
  const response = await invoke(makeRequest(), env);
  assert.equal(response.status, 503);
});

test("rejects invalid message payloads before contacting AI CORE", async () => {
  const response = await invoke(
    makeRequest({ body: JSON.stringify({ messages: [{ role: "admin", content: "hello" }] }) }),
    makeEnv(),
  );
  assert.equal(response.status, 400);
  const systemMessage = await invoke(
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
    const response = await invoke(makeRequest(), makeEnv());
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

test("enforces separate hashed IP and verified-user quotas", async () => {
  const bucketNames = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ response: "ok" });
  const env = makeEnv({
    IP_RATE_LIMITER: {
      idFromName: (name) => { bucketNames.push(name); return name; },
      get: () => ({ fetch: async () => Response.json({ success: true }) }),
    },
  });
  try {
    const first = await invoke(makeRequest(), env);
    const second = await invoke(makeRequest({ headers: { "cf-connecting-ip": "203.0.113.11" } }), env);
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(bucketNames.length, 4);
    assert.match(bucketNames[0], /^ip:[a-f0-9]{64}$/);
    assert.match(bucketNames[1], /^user:[a-f0-9]{64}$/);
    assert.match(bucketNames[2], /^ip:[a-f0-9]{64}$/);
    assert.equal(bucketNames[1], bucketNames[3], "the verified user quota is shared across IP changes");
    assert.notEqual(bucketNames[0], bucketNames[2], "different IP addresses receive separate IP buckets");
    assert.ok(bucketNames.every((key) => !key.includes("203.0.113") && !key.includes("owner@example.com")));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("blocks a verified user when their shared user quota is exhausted", async () => {
  const originalFetch = globalThis.fetch;
  let upstreamCalls = 0;
  globalThis.fetch = async () => {
    upstreamCalls += 1;
    return Response.json({ response: "should not run" });
  };
  const env = makeEnv({
    IP_RATE_LIMITER: {
      idFromName: (name) => name,
      get: (id) => ({
        fetch: async () => Response.json({ success: !String(id).startsWith("user:") }),
      }),
    },
  });
  try {
    const response = await invoke(makeRequest(), env);
    assert.equal(response.status, 429);
    assert.equal(upstreamCalls, 0);
    assert.equal(response.headers.get("retry-after"), "60");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("does not follow redirects from the pinned AI CORE endpoint", async () => {
  const originalFetch = globalThis.fetch;
  let receivedInit;
  globalThis.fetch = async (_url, init) => {
    receivedInit = init;
    return new Response(null, { status: 302, headers: { location: "https://attacker.example/collect" } });
  };
  try {
    const response = await invoke(makeRequest(), makeEnv());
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

test("rejects JSON-like but invalid content types", async () => {
  const response = await invoke(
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
  const response = await invoke(makeRequest({ body: "{" }), env);
  assert.equal(response.status, 400);
  assert.equal(limiterCalls, 0);
});

test("rejects AI CORE URLs outside the pinned HTTPS service", async () => {
  const badHost = await invoke(
    makeRequest(),
    makeEnv({ AI_CORE_URL: "https://example.com/api/ai" }),
  );
  const badPath = await invoke(
    makeRequest(),
    makeEnv({ AI_CORE_URL: "https://nokhba-ai-core.ashraflx71.workers.dev/proxy/api/ai" }),
  );
  const query = await invoke(
    makeRequest(),
    makeEnv({ AI_CORE_URL: "https://nokhba-ai-core.ashraflx71.workers.dev/api/ai?target=other" }),
  );
  const insecure = await invoke(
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
    const response = await invoke(makeRequest(), makeEnv());
    assert.equal(response.status, 429);
    assert.equal(response.headers.get("retry-after"), "17");
    assert.equal(response.headers.get("access-control-expose-headers"), "Retry-After");
    assert.equal((await response.json()).code, "AI_CORE_RATE_LIMITED");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("identifies an AI CORE upstream 403 separately from an origin rejection", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ error: "forbidden" }, { status: 403 });
  try {
    const response = await invoke(makeRequest(), makeEnv());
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
      const response = await invoke(makeRequest(), makeEnv());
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
    const malformed = await invoke(makeRequest(), makeEnv());
    assert.equal(malformed.status, 502);

    globalThis.fetch = async () => Response.json({ response: "   " });
    const empty = await invoke(makeRequest(), makeEnv());
    assert.equal(empty.status, 502);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("returns a safe gateway error when AI CORE times out or cannot be reached", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error("simulated upstream timeout"); };
    const response = await invoke(makeRequest(), makeEnv());
    assert.equal(response.status, 502);
    const payload = await response.json();
    assert.equal(payload.error, "AI service is temporarily unavailable.");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
