import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../worker.mjs";

function makeObject({ body = "video-bytes", size = 10, range } = {}) {
  return {
    size,
    range,
    body: new Response(body).body,
    httpEtag: '"nokhba-test-etag"',
    writeHttpMetadata(headers) {
      headers.set("Content-Type", "video/webm");
    },
  };
}

function makeEnv(bucket) {
  return {
    MEDIA_BUCKET: bucket,
    ASSETS: { fetch: async () => new Response("asset") },
  };
}

test("self-hosted film endpoint returns 503 until R2 is configured", async () => {
  const handler = createHandler(async () => new Response("{}"));
  const response = await handler(
    new Request("https://cinema.example/media/tears-of-steel-1080p.webm"),
    makeEnv(undefined),
  );
  assert.equal(response.status, 503);
});

test("self-hosted film endpoint streams a full WebM object", async () => {
  const bucket = {
    async get(key) {
      assert.equal(key, "tears-of-steel/tears-of-steel-1080p.webm");
      return makeObject({ body: "full-video", size: 10 });
    },
  };
  const handler = createHandler();
  const response = await handler(
    new Request("https://cinema.example/media/tears-of-steel-1080p.webm"),
    makeEnv(bucket),
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "video/webm");
  assert.equal(response.headers.get("Accept-Ranges"), "bytes");
  assert.equal(await response.text(), "full-video");
});

test("self-hosted film endpoint returns byte ranges as 206", async () => {
  const bucket = {
    async get(_key, options) {
      assert.equal(options.range.get("Range"), "bytes=2-4");
      return makeObject({
        body: "234",
        size: 10,
        range: { offset: 2, length: 3 },
      });
    },
  };
  const handler = createHandler();
  const response = await handler(
    new Request("https://cinema.example/media/tears-of-steel-1080p.webm", {
      headers: { Range: "bytes=2-4" },
    }),
    makeEnv(bucket),
  );
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("Content-Range"), "bytes 2-4/10");
  assert.equal(response.headers.get("Content-Length"), "3");
  assert.equal(await response.text(), "234");
});

test("self-hosted film endpoint answers HEAD without a body", async () => {
  const bucket = {
    async head() {
      return makeObject({ size: 1234 });
    },
  };
  const handler = createHandler();
  const response = await handler(
    new Request("https://cinema.example/media/tears-of-steel-1080p.webm", {
      method: "HEAD",
    }),
    makeEnv(bucket),
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Length"), "1234");
  assert.equal(await response.text(), "");
});

test("self-hosted film endpoint rejects unsupported methods", async () => {
  const handler = createHandler();
  const response = await handler(
    new Request("https://cinema.example/media/tears-of-steel-1080p.webm", {
      method: "POST",
    }),
    makeEnv({}),
  );
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("Allow"), "GET, HEAD");
});
