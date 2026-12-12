const MAX_BODY_BYTES = 16 *  1024;
const MAX_MESSAGES = 1;
const MAX_MESSAGE_CHARS = 3000;
const MAX_TOTAL_CHARS = 6000;
const DEFAULT_ORIGINS = Object.freeze([
  "https://nokhba-cinema-ai.ashraflx71.workers.dev",
  "https://ashraflx71.github.io",
]);

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", ...headers },
});

function securityHeaders(origin = null) {
  const headers = {
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
  };
  if (origin) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-methods"] = "POST, OPTIONS";
    headers["access-control-allow-headers"] = "content-type";
    headers["access-control-max-age"] = "600";
    headers["access-control-expose-headers"] = "Retry-After";
    headers.vary = "Origin";
  }
  return headers;
}

function allowedOrigins(env) {
  const configured = env.ALLOWED_ORIGINS || env.ALLOWED_ORIGIN || DEFAULT_ORIGINS.join(",");
  return new Set(configured.split(",").map((value) => value.trim()).filter(Boolean));
}

async function readJson(request) {
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_BODY_BYTES) return { error: "Request body is too large.", status: 413 };
  if (!request.body) return { error: "Request body is required.", status: 400 };

  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return { error: "Request body is too large.", status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { error: "Invalid request body.", status: 400 };
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return { body: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { error: "Malformed JSON.", status: 400 };
  }
}

function validateMessages(body) {
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      !Array.isArray(body.messages) || body.messages.length < 1 ||
      body.messages.length > MAX_MESSAGES) {
    return { error: "Invalid messages array.", status: 400 };
  }

  let total = 0;
  const messages = [];
  for (const item of body.messages) {
    if (!item || item.role !== "user" ||
        typeof item.content !== "string" || !item.content.trim()) {
      return { error: "Each message needs a valid role and non-empty text.", status: 400 };
    }
    if (item.content.length > MAX_MESSAGE_CHARS) {
      return { error: "A message is too long.", status: 400 };
    }
    total += item.content.length;
    messages.push({ role: item.role, content: item.content });
  }
  if (total > MAX_TOTAL_CHARS) return { error: "Conversation is too long.", status: 400 };
  return { messages };
}

async function checkIpLimit(request, env, identityEmail) {
  const ip = request.headers.get("cf-connecting-ip");
  if (!ip || typeof identityEmail !== "string" || !identityEmail ||
      !env.IP_RATE_LIMITER ||
      typeof env.IP_RATE_LIMITER.idFromName !== "function" ||
      typeof env.IP_RATE_LIMITER.get !== "function") {
    throw new Error("Rate limiter is not configured.");
  }

  const hmacKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.CINEMA_APP_KEY),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const hashKey = async (value) => {
    const digest = await crypto.subtle.sign("HMAC", hmacKey, new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  };
  const ipKey = await hashKey(ip);
  const userKey = await hashKey(identityEmail);
  const checkBucket = async (key, limit) => {
    const stub = env.IP_RATE_LIMITER.get(env.IP_RATE_LIMITER.idFromName(key));
    if (!stub || typeof stub.fetch !== "function") {
      throw new Error("Rate limiter binding is unavailable.");
    }
    const response = await stub.fetch("https://cinema-rate-limiter.internal/check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ limit, windowMs: 60_000 }),
    });
    if (!response.ok) throw new Error("Rate limiter request failed.");
    let decision;
    try {
      decision = await response.json();
    } catch {
      throw new Error("Rate limiter returned invalid JSON.");
    }
    if (typeof decision?.success !== "boolean") {
      throw new Error("Rate limiter returned an invalid decision.");
    }
    return decision.success;
  };

  // Origin is not authentication. Enforce both per-IP and per-verified-user
  // quotas; keyed-hash identifiers before using them as Durable Object names.
  if (!await checkBucket(`ip:${ipKey}`, 5)) return "limited";
  if (!await checkBucket(`user:${userKey}`, 5)) return "limited";
  return "allowed";
}

function validCoreUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname === "nokhba-ai-core.ashraflx71.workers.dev" &&
      (url.port === "" || url.port === "443") &&
      url.pathname === "/api/ai" &&
      !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

async function getAuthorizedAccessIdentity(ctx, env) {
  const allowedEmail = typeof env.ACCESS_ALLOWED_EMAIL === "string"
    ? env.ACCESS_ALLOWED_EMAIL.trim().toLowerCase()
    : "";
  if (!allowedEmail || !ctx?.access || typeof ctx.access.getIdentity !== "function") return null;
  try {
    const identity = await ctx.access.getIdentity();
    const email = typeof identity?.email === "string"
      ? identity.email.trim().toLowerCase()
      : "";
    return email && email === allowedEmail ? email : null;
  } catch {
    return null;
  }
}

async function handleAI(request, env, origin, ctx) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: securityHeaders(origin) });
  }
  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405, {
      ...securityHeaders(origin), allow: "POST, OPTIONS",
    });
  }
  // Origin is not authentication. Require a verified Cloudflare Access identity
  // before parsing requests or consuming any rate-limit quota.
  const authorizedEmail = await getAuthorizedAccessIdentity(ctx, env);
  if (!authorizedEmail) {
    return json({ error: "Cloudflare Access authentication required.", code: "ACCESS_REQUIRED" }, 403, securityHeaders(origin));
  }
  const contentType = (request.headers.get("content-type") || "")
    .split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return json({ error: "Content-Type must be application/json." }, 415, securityHeaders(origin));
  }
  if (typeof env.CINEMA_APP_KEY !== "string" || env.CINEMA_APP_KEY.length < 32 ||
      !validCoreUrl(env.AI_CORE_URL)) {
    return json({ error: "AI gateway is not configured." }, 503, securityHeaders(origin));
  }

  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, parsed.status, securityHeaders(origin));
  const validated = validateMessages(parsed.body);
  if (validated.error) return json({ error: validated.error }, validated.status, securityHeaders(origin));

  // Invalid payloads must not consume a caller's request quota.
  let limitDecision;
  try {
    limitDecision = await checkIpLimit(request, env, authorizedEmail);
  } catch {
    limitDecision = "unavailable";
  }
  if (limitDecision === "limited") {
    return json({ error: "Request limit reached. Please try again shortly." }, 429, {
      ...securityHeaders(origin), "retry-after": "60",
    });
  }
  if (limitDecision !== "allowed") {
    return json({ error: "Rate limiting service is temporarily unavailable." }, 503, securityHeaders(origin));
  }

  try {
    const upstream = await fetch(env.AI_CORE_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.CINEMA_APP_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ messages: validated.messages }),
      signal: AbortSignal.timeout(20_000),
      redirect: "manual",
    });

    // Never forward the server-side credential through an upstream redirect.
    if (upstream.status >= 300 && upstream.status < 400) {
      return json({ error: "AI service returned an unexpected redirect." }, 502, securityHeaders(origin));
    }

    if (!upstream.ok) {
      const status = [401, 403, 429, 503].includes(upstream.status) ? upstream.status : 502;
      const message = status === 429 ? "AI request limit reached. Please try again shortly."
        : status === 503 ? "AI service is temporarily unavailable."
          : "AI request could not be completed.";
      const retryAfter = upstream.headers.get("retry-after") || "";
      const retryAfterSeconds = /^[0-9]{1,4}$/.test(retryAfter)
        ? Math.min(3600, Math.max(1, Number(retryAfter)))
        : 60;
      const code = status === 403 ? "AI_CORE_FORBIDDEN"
        : status === 429 ? "AI_CORE_RATE_LIMITED"
          : "AI_CORE_UPSTREAM_ERROR";
      return json({ error: message, code }, status, {
        ...securityHeaders(origin),
        ...(status === 429 ? { "retry-after": String(retryAfterSeconds) } : {}),
      });
    }

    let payload;
    try {
      payload = await upstream.json();
    } catch {
      return json({ error: "AI service returned an invalid response." }, 502, securityHeaders(origin));
    }
    if (typeof payload?.response !== "string" || !payload.response.trim()) {
      return json({ error: "AI service returned no text." }, 502, securityHeaders(origin));
    }
    return json({ response: payload.response }, 200, securityHeaders(origin));
  } catch {
    return json({ error: "AI service is temporarily unavailable." }, 502, securityHeaders(origin));
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ service: "NOKHBA CINEMA AI GATEWAY", status: "ok" }, 200, {
        ...securityHeaders(),
      });
    }
    if (url.pathname !== "/api/ai") {
      return json({ error: "Not found." }, 404, securityHeaders());
    }

    const origin = request.headers.get("Origin");
    if (!origin || !allowedOrigins(env).has(origin)) {
      return json({ error: "Origin not allowed.", code: "ORIGIN_NOT_ALLOWED" }, 403, securityHeaders());
    }
    return handleAI(request, env, origin, ctx);
  },
};

export class IpRateLimiter {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    if (request.method !== "POST") return new Response("Method not allowed.", { status: 405 });
    let input;
    try {
      input = await request.json();
    } catch {
      return json({ success: false }, 400);
    }
    const limit = Number(input.limit);
    const windowMs = Number(input.windowMs);
    if (!Number.isInteger(limit) || limit < 1 || !Number.isInteger(windowMs) || windowMs < 1000) {
      return json({ success: false }, 400);
    }

    const now = Date.now();
    const success = await this.state.storage.transaction(async (txn) => {
      let bucket = await txn.get("bucket");
      if (!bucket || now - bucket.startedAt >= windowMs) {
        bucket = { startedAt: now, count: 0 };
      }
      if (bucket.count >= limit) {
        await txn.put("bucket", bucket);
        return false;
      }
      bucket.count += 1;
      await txn.put("bucket", bucket);
      return true;
    });
    return json({ success });
  }
}
