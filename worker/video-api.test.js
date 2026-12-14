import test from "node:test";
import assert from "node:assert/strict";
import { handleVideoScript, validateInput, validateModelDraft } from "./video-api.js";

const sample = {
  title: "الإسكندرية القديمة",
  idea: "فيلم تعليمي عن تاريخ المدينة ومعالمها.",
  type: "documentary",
  language: "ar",
  target_seconds: 30,
  aspect_ratio: "16:9",
  narration: true,
  captions: true,
};

test("validates title-first input without image fields", () => {
  const result = validateInput(sample);
  assert.equal(result.error, undefined);
  assert.equal(result.value.title, sample.title);
});

test("rejects empty title and oversized idea", () => {
  assert.equal(validateInput({ ...sample, title: " " }).status, 400);
  assert.equal(validateInput({ ...sample, idea: "x".repeat(5001) }).status, 413);
});

test("rejects unsupported durations", () => {
  assert.equal(validateInput({ ...sample, target_seconds: 45 }).status, 400);
});

test("accepts a well-formed scene plan near the requested duration", () => {
  const draft = validateModelDraft(JSON.stringify({
    script: "نص سيناريو تجريبي.",
    scenes: [1, 2, 3].map((scene) => ({
      scene,
      duration_seconds: 10,
      narration: "تعليق صوتي.",
      visual_prompt: "مشهد سينمائي أصلي.",
    })),
  }), 30);
  assert.equal(draft.scenes.length, 3);
});

test("rejects malformed or overlong scene durations", () => {
  assert.throws(() => validateModelDraft(JSON.stringify({
    script: "نص",
    scenes: [{ duration_seconds: 20, narration: "", visual_prompt: "" }],
  }), 30));
});

test("fails closed when the caller origin is not allowlisted", async () => {
  const request = new Request("https://cinema.example/api/video/script", {
    method: "POST",
    headers: { origin: "https://evil.example", "content-type": "application/json" },
    body: JSON.stringify(sample),
  });
  const response = await handleVideoScript(request, {
    CINEMA_FRONTEND_ORIGINS: "https://cinema.example",
    AI_CORE_URL: "https://core.example",
    CINEMA_APP_KEY: "x".repeat(40),
  }, async () => { throw new Error("upstream must not be called"); });
  assert.equal(response.status, 403);
});

test("proxies script generation server-side and returns a draft only", async () => {
  const request = new Request("https://cinema.example/api/video/script", {
    method: "POST",
    headers: { origin: "https://cinema.example", "content-type": "application/json" },
    body: JSON.stringify(sample),
  });
  let observed;
  const response = await handleVideoScript(request, {
    CINEMA_FRONTEND_ORIGINS: "https://cinema.example",
    AI_CORE_URL: "https://core.example",
    CINEMA_APP_KEY: "s".repeat(40),
  }, async (url, options) => {
    observed = { url: String(url), options };
    return new Response(JSON.stringify({
      response: JSON.stringify({
        script: "سيناريو تجريبي.",
        scenes: [1, 2, 3].map((scene) => ({
          scene,
          duration_seconds: 10,
          narration: "تعليق.",
          visual_prompt: "مشهد.",
        })),
      }),
    }), { status: 200, headers: { "content-type": "application/json" } });
  });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.status, "draft");
  assert.equal(data.generation_requires_confirmation, true);
  assert.equal(observed.url, "https://core.example/api/ai");
  assert.equal(observed.options.headers.authorization, `Bearer ${"s".repeat(40)}`);
  assert.equal(JSON.stringify(data).includes("s".repeat(40)), false);
});


test("rejects empty scripts and empty scene prompts", () => {
  assert.throws(() => validateModelDraft(JSON.stringify({
    script: "   ",
    scenes: [{ duration_seconds: 10, narration: "تعليق", visual_prompt: "مشهد" }],
  }), 10));
  assert.throws(() => validateModelDraft(JSON.stringify({
    script: "سيناريو",
    scenes: [{ duration_seconds: 10, narration: " ", visual_prompt: "مشهد" }],
  }), 10));
  assert.throws(() => validateModelDraft(JSON.stringify({
    script: "سيناريو",
    scenes: [{ duration_seconds: 10, narration: "تعليق", visual_prompt: "" }],
  }), 10));
});

test("answers CORS preflight only for an allowlisted origin", async () => {
  const request = new Request("https://cinema.example/api/video/script", {
    method: "OPTIONS",
    headers: { origin: "https://cinema.example" },
  });
  const response = await handleVideoScript(request, {
    CINEMA_FRONTEND_ORIGINS: "https://cinema.example",
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), "https://cinema.example");
});

test("rejects unsupported methods without calling AI Core", async () => {
  const request = new Request("https://cinema.example/api/video/script", {
    method: "GET",
    headers: { origin: "https://cinema.example" },
  });
  const response = await handleVideoScript(request, {
    CINEMA_FRONTEND_ORIGINS: "https://cinema.example",
    AI_CORE_URL: "https://core.example",
    CINEMA_APP_KEY: "s".repeat(40),
  }, async () => { throw new Error("upstream must not be called"); });
  assert.equal(response.status, 405);
});


test("rejects JSON-like but non-JSON media types", async () => {
  const request = new Request("https://cinema.example/api/video/script", {
    method: "POST",
    headers: { origin: "https://cinema.example", "content-type": "application/jsonp" },
    body: JSON.stringify(sample),
  });
  const response = await handleVideoScript(request, {
    CINEMA_FRONTEND_ORIGINS: "https://cinema.example",
    AI_CORE_URL: "https://core.example",
    CINEMA_APP_KEY: "s".repeat(40),
  }, async () => { throw new Error("upstream must not be called"); });
  assert.equal(response.status, 415);
});

const validUpstreamBody = JSON.stringify({
  response: JSON.stringify({
    script: "سيناريو تجريبي.",
    scenes: [1, 2, 3].map((scene) => ({
      scene,
      duration_seconds: 10,
      narration: "تعليق.",
      visual_prompt: "مشهد.",
    })),
  }),
});

test("rejects upstream responses that are not declared as JSON", async () => {
  const request = new Request("https://cinema.example/api/video/script", {
    method: "POST",
    headers: { origin: "https://cinema.example", "content-type": "application/json" },
    body: JSON.stringify(sample),
  });
  const response = await handleVideoScript(request, {
    CINEMA_FRONTEND_ORIGINS: "https://cinema.example",
    AI_CORE_URL: "https://core.example",
    CINEMA_APP_KEY: "s".repeat(40),
  }, async () => new Response(validUpstreamBody, {
    status: 200,
    headers: { "content-type": "text/plain" },
  }));
  assert.equal(response.status, 502);
});

test("rejects oversized upstream responses before JSON parsing", async () => {
  const request = new Request("https://cinema.example/api/video/script", {
    method: "POST",
    headers: { origin: "https://cinema.example", "content-type": "application/json" },
    body: JSON.stringify(sample),
  });
  const response = await handleVideoScript(request, {
    CINEMA_FRONTEND_ORIGINS: "https://cinema.example",
    AI_CORE_URL: "https://core.example",
    CINEMA_APP_KEY: "s".repeat(40),
  }, async () => new Response(validUpstreamBody + " ".repeat(160 * 1024 + 1), {
    status: 200,
    headers: { "content-type": "application/json" },
  }));
  assert.equal(response.status, 502);
});
