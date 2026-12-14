/**
 * NOKHBA CINEMA AI — server-side video script adapter.
 *
 * Deployment is intentionally separate from the static site. This module is
 * not active until wired to a Cloudflare Worker entry point and configured
 * with AI_CORE_URL, CINEMA_APP_KEY, and CINEMA_FRONTEND_ORIGINS.
 */
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

const MAX_BODY_BYTES = 8 * 1024;
const ALLOWED_LANGUAGES = new Set(["ar", "en", "ar-en"]);
const ALLOWED_TYPES = new Set([
  "documentary", "cinematic", "educational", "islamic", "animation", "advert",
]);
const ALLOWED_DURATIONS = new Set([30, 60]);
const ALLOWED_RATIOS = new Set(["16:9", "9:16", "1:1"]);

function reply(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...headers },
  });
}

function configuredOrigins(env) {
  return (env.CINEMA_FRONTEND_ORIGINS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function corsFor(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = configuredOrigins(env);
  if (!origin || !allowed.includes(origin)) return null;
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "600",
    vary: "Origin",
  };
}

async function readBoundedJson(request) {
  const type = request.headers.get("content-type") || "";
  const mediaType = type.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    return { error: "Content-Type must be application/json.", status: 415 };
  }
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) {
    return { error: "Request body is too large.", status: 413 };
  }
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

const MAX_UPSTREAM_RESPONSE_BYTES = 160 * 1024;

async function readBoundedUpstreamJson(response) {
  const type = response.headers.get("content-type") || "";
  const mediaType = type.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") throw new Error("invalid_upstream_content_type");

  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > MAX_UPSTREAM_RESPONSE_BYTES || !response.body) {
    throw new Error("invalid_upstream_size");
  }

  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_UPSTREAM_RESPONSE_BYTES) {
      await reader.cancel();
      throw new Error("invalid_upstream_size");
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  return JSON.parse(raw);
}

function validateInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "A JSON object is required.", status: 400 };
  }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const idea = typeof body.idea === "string" ? body.idea.trim() : "";
  if (!title || !idea) return { error: "Film title and idea are required.", status: 400 };
  if (title.length > 100 || idea.length > 5000) {
    return { error: "Film title or idea is too long.", status: 413 };
  }
  const type = ALLOWED_TYPES.has(body.type) ? body.type : "documentary";
  const language = ALLOWED_LANGUAGES.has(body.language) ? body.language : "ar";
  const targetSeconds = Number(body.target_seconds);
  const aspectRatio = body.aspect_ratio;
  if (!ALLOWED_DURATIONS.has(targetSeconds) || !ALLOWED_RATIOS.has(aspectRatio)) {
    return { error: "Unsupported film duration or aspect ratio.", status: 400 };
  }
  return {
    value: {
      title,
      idea,
      type,
      language,
      target_seconds: targetSeconds,
      aspect_ratio: aspectRatio,
      narration: body.narration === true,
      captions: body.captions === true,
    },
  };
}

function makePrompt(input) {
  return [
    "أنت كاتب سيناريو ومخطط مشاهد محترف في استوديو NOKHBA CINEMA.",
    "أنشئ مسودة سيناريو تعليمية/سينمائية أمينة للفكرة، ولا تخترع حقائق تاريخية أو دينية.",
    "أعد النتيجة JSON صالحاً فقط دون Markdown أو أي نص خارجه.",
    "البنية المطلوبة: {",
    '  "script": "النص الكامل للسيناريو",',
    '  "scenes": [{"scene":1,"duration_seconds":8,"narration":"...","visual_prompt":"..."}]',
    "}",
    "اجعل مجموع مدد المشاهد قريباً من المدة المطلوبة. كل مشهد من 4 إلى 12 ثانية.",
    "اكتب وصفاً بصرياً أصلياً لكل مشهد، ولا تطلب من المستخدم رفع صور.",
    "لا تذكر أنك أنشأت فيديو؛ هذه مرحلة كتابة السيناريو وتقسيم المشاهد فقط.",
    "إذا كان المحتوى إسلامياً أو تاريخياً، تجنب نسبة رواية أو نص ديني دون تحقق، وميّز بوضوح بين المعلومة الموثقة والتصور الدرامي.",
    "بيانات المشروع:",
    JSON.stringify(input),
  ].join("\n");
}

function validateModelDraft(text, targetSeconds) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("invalid_draft");
  }
  if (!parsed || typeof parsed.script !== "string" ||
      !parsed.script.trim() || parsed.script.length > 20000 ||
      !Array.isArray(parsed.scenes) || parsed.scenes.length < 1 ||
      parsed.scenes.length > 100) {
    throw new Error("invalid_draft");
  }
  let total = 0;
  const scenes = [];
  for (let i = 0; i < parsed.scenes.length; i += 1) {
    const scene = parsed.scenes[i];
    const duration = Number(scene?.duration_seconds);
    if (!Number.isInteger(duration) || duration < 4 || duration > 12 ||
        typeof scene?.narration !== "string" || !scene.narration.trim() ||
        typeof scene?.visual_prompt !== "string" || !scene.visual_prompt.trim() ||
        scene.narration.length > 3000 || scene.visual_prompt.length > 3000) {
      throw new Error("invalid_draft");
    }
    total += duration;
    scenes.push({
      scene: i + 1,
      duration_seconds: duration,
      narration: scene.narration,
      visual_prompt: scene.visual_prompt,
    });
  }
  if (Math.abs(total - targetSeconds) > 12) throw new Error("invalid_draft");
  return { script: parsed.script.trim(), scenes };
}

export async function handleVideoScript(request, env, fetchImpl = fetch) {
  const cors = corsFor(request, env);
  if (!cors) return reply({ error: "Origin not allowed or service is not configured." }, 403);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...JSON_HEADERS, ...cors } });
  }
  if (request.method !== "POST") {
    return reply({ error: "Method not allowed." }, 405, { ...cors, allow: "POST, OPTIONS" });
  }
  if (typeof env.AI_CORE_URL !== "string" || !/^https:\/\//.test(env.AI_CORE_URL) ||
      typeof env.CINEMA_APP_KEY !== "string" || env.CINEMA_APP_KEY.length < 32) {
    return reply({ error: "AI script service is not configured." }, 503, cors);
  }

  const parsed = await readBoundedJson(request);
  if (parsed.error) return reply({ error: parsed.error }, parsed.status, cors);
  const validated = validateInput(parsed.body);
  if (validated.error) return reply({ error: validated.error }, validated.status, cors);

  try {
    const upstream = await fetchImpl(new URL("/api/ai", env.AI_CORE_URL), {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.CINEMA_APP_KEY}`,
        "content-type": "application/json",
      },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        messages: [
          { role: "system", content: "Return only valid JSON matching the requested schema." },
          { role: "user", content: makePrompt(validated.value) },
        ],
      }),
    });
    if (!upstream.ok) {
      return reply(
        { error: upstream.status === 429
          ? "AI request limit reached. Please try again shortly."
          : "AI script service is temporarily unavailable." },
        upstream.status === 429 ? 429 : 502,
        cors,
      );
    }
    const result = await readBoundedUpstreamJson(upstream);
    if (typeof result?.response !== "string") {
      return reply({ error: "AI service returned an invalid response." }, 502, cors);
    }
    const draft = validateModelDraft(result.response, validated.value.target_seconds);
    return reply({
      status: "draft",
      title: validated.value.title,
      script: draft.script,
      scenes: draft.scenes,
      estimated_clips: draft.scenes.length,
      generation_requires_confirmation: true,
    }, 200, cors);
  } catch {
    return reply({ error: "Could not prepare the film script. Please try again." }, 502, cors);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/video/script") {
      return handleVideoScript(request, env);
    }
    return reply({ error: "Not found." }, 404);
  },
};

export { validateInput, validateModelDraft };
