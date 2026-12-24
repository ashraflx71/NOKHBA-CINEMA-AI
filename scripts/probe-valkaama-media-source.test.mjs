import test from "node:test";
import assert from "node:assert/strict";
import { probeMediaSource } from "./probe-valkaama-media-source.mjs";

test("accepts a bounded HTTP byte-range response and reads only the requested bytes", async () => {
  let request;
  const result = await probeMediaSource(async (url, options) => {
    request = { url: String(url), range: options.headers.Range, method: options.method };
    return new Response(new Uint8Array(1024), {
      status: 206,
      headers: {
        "content-range": "bytes 0-1023/987654321",
        "content-type": "video/x-matroska"
      }
    });
  });
  assert.equal(request.range, "bytes=0-1023");
  assert.equal(request.method, "GET");
  assert.equal(result.ok, true);
  assert.equal(result.totalBytes, 987654321);
  assert.equal(result.bytesRead, 1024);
});

test("rejects an origin that ignores the Range header", async () => {
  const result = await probeMediaSource(async () => new Response(new Uint8Array(32), {
    status: 200,
    headers: { "content-type": "video/x-matroska" }
  }));
  assert.equal(result.ok, false);
  assert.match(result.reason, /HTTP 206 byte-range/);
});

test("rejects malformed or oversized Content-Range responses", async () => {
  const result = await probeMediaSource(async () => new Response(new Uint8Array(1024), {
    status: 206,
    headers: { "content-range": "bytes 0-999999/2000000", "content-type": "video/x-matroska" }
  }));
  assert.equal(result.ok, false);
  assert.match(result.reason, /invalid or incomplete Content-Range/);
});

test("cancels a response body that exceeds the declared 1 KiB range", async () => {
  let cancelled = false;
  const result = await probeMediaSource(async () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(4096)); },
    cancel() { cancelled = true; }
  }), {
    status: 206,
    headers: {
      "content-range": "bytes 0-1023/987654321",
      "content-type": "video/x-matroska"
    }
  }));
  assert.equal(result.ok, false);
  assert.equal(result.bytesRead, 4096);
  assert.match(result.reason, /exceeded the declared byte range/);
  assert.equal(cancelled, true);
});

test("reports network failures without throwing", async () => {
  const result = await probeMediaSource(async () => { throw new Error("offline"); });
  assert.equal(result.ok, false);
  assert.match(result.reason, /offline/);
});
