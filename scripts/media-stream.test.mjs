import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { createHandler } from "../worker.mjs";

function makeEnv(assetBytes) {
  const requests = [];
  return {
    requests,
    ASSETS: {
      async fetch(request) {
        requests.push(request);
        if (request.method === "HEAD") {
          return new Response(null, {
            status: 200,
            headers: { "Content-Type": "video/webm", "Content-Length": String(assetBytes.length) },
          });
        }
        // Cloudflare Static Assets ignores Range and returns the full asset as 200.
        return new Response(assetBytes, {
          status: 200,
          headers: { "Content-Type": "video/webm", "Content-Length": String(assetBytes.length) },
        });
      },
    },
  };
}

const VIDEO_PATH = "/Sintel_webm_extract.webm";
const SAMPLE = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

test("homepage and movie library reference the committed root-level video asset", () => {
  const videoPath = new URL("../Sintel_webm_extract.webm", import.meta.url);
  const homepage = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const library = readFileSync(new URL("../movies.html", import.meta.url), "utf8");
  const wrangler = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");

  assert.ok(statSync(videoPath).size > 100_000, "the licensed video asset must be present and non-empty");
  assert.match(homepage, /<source src="\/Sintel_webm_extract\.webm" type="video\/webm">/);
  assert.match(library, /<source src="\/Sintel_webm_extract\.webm" type="video\/webm">/);
  assert.match(wrangler, /"\/Sintel_webm_extract\.webm"/);
});

test("same-origin root video path serves the complete static asset", async () => {
  const env = makeEnv(SAMPLE);
  const response = await createHandler()(new Request("https://cinema.example" + VIDEO_PATH), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "video/webm");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), SAMPLE);
  assert.equal(env.requests.length, 1);
  assert.equal(env.requests[0].headers.has("Range"), false);
});

test("same-origin root video path slices a byte range into a valid 206 response", async () => {
  const env = makeEnv(SAMPLE);
  const request = new Request("https://cinema.example" + VIDEO_PATH, { headers: { Range: "bytes=2-5" } });
  const response = await createHandler()(request, env);
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("Content-Range"), "bytes 2-5/10");
  assert.equal(response.headers.get("Accept-Ranges"), "bytes");
  assert.equal(response.headers.get("Content-Length"), "4");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), new Uint8Array([2, 3, 4, 5]));
  assert.equal(env.requests[0].headers.has("Range"), false);
});

test("suffix byte ranges are supported", async () => {
  const response = await createHandler()(new Request("https://cinema.example" + VIDEO_PATH, {
    headers: { Range: "bytes=-3" },
  }), makeEnv(SAMPLE));
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("Content-Range"), "bytes 7-9/10");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), new Uint8Array([7, 8, 9]));
});

test("unsatisfiable byte ranges return 416", async () => {
  const response = await createHandler()(new Request("https://cinema.example" + VIDEO_PATH, {
    headers: { Range: "bytes=20-30" },
  }), makeEnv(SAMPLE));
  assert.equal(response.status, 416);
  assert.equal(response.headers.get("Content-Range"), "bytes */10");
});

test("same-origin root video path forwards HEAD requests without a body", async () => {
  const env = makeEnv(SAMPLE);
  const request = new Request("https://cinema.example" + VIDEO_PATH, { method: "HEAD" });
  const response = await createHandler()(request, env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Length"), "10");
  assert.equal(await response.text(), "");
});
