import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { createHandler } from "../worker.mjs";

function makeEnv(assetResponse) {
  const requests = [];
  return {
    requests,
    ASSETS: {
      async fetch(request) {
        requests.push(request);
        return assetResponse(request);
      },
    },
  };
}

test("homepage and movie library reference the committed root-level video asset", () => {
  const videoPath = new URL("../Sintel_webm_extract.webm", import.meta.url);
  const homepage = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const library = readFileSync(new URL("../movies.html", import.meta.url), "utf8");

  assert.ok(statSync(videoPath).size > 100_000, "the licensed video asset must be present and non-empty");
  assert.match(homepage, /<source src="\/Sintel_webm_extract\.webm" type="video\/webm">/);
  assert.match(library, /<source src="\/Sintel_webm_extract\.webm" type="video\/webm">/);
});

test("same-origin media route serves the static video asset without R2", async () => {
  const env = makeEnv(async () => new Response("licensed-video", {
    status: 200,
    headers: { "Content-Type": "video/webm" },
  }));
  const handler = createHandler();
  const request = new Request("https://cinema.example/media/sintel-extract.webm");
  const response = await handler(request, env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "video/webm");
  assert.equal(await response.text(), "licensed-video");
  assert.equal(env.requests.length, 1);
  assert.equal(new URL(env.requests[0].url).pathname, "/media/sintel-extract.webm");
});

test("same-origin media route forwards byte-range requests unchanged", async () => {
  const env = makeEnv(async (request) => {
    assert.equal(request.method, "GET");
    assert.equal(request.headers.get("Range"), "bytes=0-4");
    return new Response("bytes", {
      status: 206,
      headers: {
        "Content-Type": "video/webm",
        "Content-Range": "bytes 0-4/10",
        "Accept-Ranges": "bytes",
      },
    });
  });
  const handler = createHandler();
  const request = new Request("https://cinema.example/media/sintel-extract.webm", {
    headers: { Range: "bytes=0-4" },
  });
  const response = await handler(request, env);
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("Content-Range"), "bytes 0-4/10");
  assert.equal(await response.text(), "bytes");
});

test("same-origin media route forwards HEAD requests unchanged", async () => {
  const env = makeEnv(async (request) => {
    assert.equal(request.method, "HEAD");
    return new Response(null, {
      status: 200,
      headers: { "Content-Type": "video/webm", "Content-Length": "777" },
    });
  });
  const handler = createHandler();
  const request = new Request("https://cinema.example/media/sintel-extract.webm", {
    method: "HEAD",
  });
  const response = await handler(request, env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Length"), "777");
  assert.equal(await response.text(), "");
});
