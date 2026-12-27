import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { handleB2MediaRequest, approvedMediaItem, getB2Config, territoryAllowsRequest } from "../b2-media.mjs";

const config = {
  B2_ENDPOINT: "https://s3.us-west-004.backblazeb2.com",
  B2_BUCKET: "nokhba-cinema-media",
  B2_KEY_ID: "test-key-id",
  B2_APPLICATION_KEY: "test-application-secret",
};
const approvedItem = () => ({
  id: "sample-feature",
  title: "Verified feature",
  mediaPath: "/media/sample-feature.mp4",
  sourceRef: "https://rights.example/sample-feature",
  storageKey: "approved/sample-feature.mp4",
  rights: {
    status: "approved",
    basis: "Verified CC BY 4.0 rights and source provenance",
    reviewedAt: "2026-12-25",
    evidenceRef: "RIGHTS-TEST-001",
    territory: "Egypt",
    commercialUse: true,
    audioEvidenceRef: "AUDIO-001",
    musicEvidenceRef: "MUSIC-001",
    posterEvidenceRef: "POSTER-001"
  }
});

const crypto = webcrypto;
const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const encoder = new TextEncoder();
const toHex = (bytes) => [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, "0")).join("");
async function digest(value) {
  return toHex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}
async function sign(key, value) {
  const imported = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", imported, encoder.encode(value)));
}
async function independentlyVerifySigV4(url, init) {
  const authorization = init.headers.get("Authorization");
  const date = init.headers.get("x-amz-date");
  const credential = authorization.match(/Credential=([^/]+)\/(\d{8})\/([^/]+)\/s3\/aws4_request/);
  const signature = authorization.match(/Signature=([a-f0-9]{64})$/)?.[1];
  assert.ok(credential && signature, "SigV4 authorization fields must be present");
  const [, keyId, dateStamp, region] = credential;
  assert.equal(keyId, config.B2_KEY_ID);
  assert.equal(date.slice(0, 8), dateStamp);
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalHeaders = "host:" + url.host + "\n"
    + "x-amz-content-sha256:" + EMPTY_SHA256 + "\n"
    + "x-amz-date:" + date + "\n";
  const canonicalRequest = [
    init.method, url.pathname, "", canonicalHeaders + signedHeaders, EMPTY_SHA256
  ].join("\n");
  const scope = dateStamp + "/" + region + "/s3/aws4_request";
  const stringToSign = ["AWS4-HMAC-SHA256", date, scope, await digest(canonicalRequest)].join("\n");
  const dateKey = await sign(encoder.encode("AWS4" + config.B2_APPLICATION_KEY), dateStamp);
  const regionKey = await sign(dateKey, region);
  const serviceKey = await sign(regionKey, "s3");
  const signingKey = await sign(serviceKey, "aws4_request");
  assert.equal(toHex(await sign(signingKey, stringToSign)), signature,
    "Authorization signature must match an independently reconstructed AWS SigV4 canonical request");
}

function mediaRequest(url, init, country = "EG") {
  const request = new Request(url, init);
  if (country !== null) Object.defineProperty(request, "cf", { value: { country } });
  return request;
}
function envFor(item = approvedItem(), overrides = {}) {
  return {
    ...config,
    ...overrides,
    ASSETS: {
      fetch: async (request) => {
        assert.equal(new URL(request.url).pathname, "/library/catalog.json");
        return Response.json({ schemaVersion: 1, items: item ? [item] : [] });
      }
    }
  };
}

test("valid B2 configuration accepts only HTTPS Backblaze S3 endpoints", () => {
  assert.equal(getB2Config(config).region, "us-west-004");
  for (const overrides of [
    { B2_ENDPOINT: "http://s3.us-west-004.backblazeb2.com" },
    { B2_ENDPOINT: "https://evil.example" },
    { B2_ENDPOINT: "https://s3.us-west-004.backblazeb2.com/other" },
    { B2_BUCKET: "../private" },
    { B2_ENDPOINT: "https://user@s3.us-west-004.backblazeb2.com" }
  ]) assert.equal(getB2Config({ ...config, ...overrides }), null);
});

test("rights gate requires approved commercial evidence and a safe object key", () => {
  assert.equal(approvedMediaItem(approvedItem(), "/media/sample-feature.mp4"), true);
  const invalid = [
    (item) => { item.rights.status = "pending"; },
    (item) => { item.rights.commercialUse = false; },
    (item) => { item.rights.evidenceRef = ""; },
    (item) => { item.sourceRef = ""; },
    (item) => { item.rights.audioEvidenceRef = ""; },
    (item) => { item.rights.musicEvidenceRef = ""; },
    (item) => { item.rights.posterEvidenceRef = ""; },
    (item) => { item.storageKey = "../outside.mp4"; },
    (item) => { item.storageKey = "/absolute.mp4"; },
    (item) => { item.mediaPath = "/media/../secret.mp4"; }
  ];
  for (const mutate of invalid) {
    const item = approvedItem();
    mutate(item);
    assert.equal(approvedMediaItem(item, "/media/sample-feature.mp4"), false);
  }
});

test("action-film B2 streaming requires reviewed Arabic subtitle and adaptation evidence", () => {
  const item = approvedItem();
  item.category = "action-films";
  assert.equal(approvedMediaItem(item, "/media/sample-feature.mp4"), false);
  item.subtitlePath = "/media/sample-feature-ar.vtt";
  item.subtitleLanguage = "ar";
  item.subtitleStatus = "reviewed";
  item.rights.adaptationsAllowed = true;
  item.rights.subtitleEvidenceRef = "SUBTITLE-001";
  assert.equal(approvedMediaItem(item, "/media/sample-feature.mp4"), true);
  item.rights.subtitleEvidenceRef = "";
  assert.equal(approvedMediaItem(item, "/media/sample-feature.mp4"), false);
});

test("GET streams the signed object through the same-origin route and forwards one byte range", async () => {
  let upstreamUrl;
  let upstreamInit;
  const handlerFetch = async (url, init) => {
    upstreamUrl = new URL(url);
    upstreamInit = init;
    return new Response("partial-video", {
      status: 206,
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": "13",
        "Content-Range": "bytes 0-12/100",
        "ETag": '"sample-etag"',
        "Accept-Ranges": "bytes"
      }
    });
  };
  const request = mediaRequest("https://cinema.example/media/sample-feature.mp4", {
    headers: { Range: "bytes=0-12" }
  });
  const response = await handleB2MediaRequest(request, envFor(), handlerFetch);
  assert.equal(response.status, 206);
  assert.equal(await response.text(), "partial-video");
  assert.equal(upstreamUrl.origin, "https://s3.us-west-004.backblazeb2.com");
  assert.equal(upstreamUrl.pathname, "/nokhba-cinema-media/approved/sample-feature.mp4");
  assert.equal(upstreamInit.method, "GET");
  assert.equal(upstreamInit.headers.get("Range"), "bytes=0-12");
  await independentlyVerifySigV4(upstreamUrl, upstreamInit);
  assert.match(upstreamInit.headers.get("Authorization"), /^AWS4-HMAC-SHA256 Credential=test-key-id\//);
  assert.equal(response.headers.get("Content-Range"), "bytes 0-12/100");
  assert.equal(response.headers.get("Accept-Ranges"), "bytes");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
});

test("HEAD checks the same approved object without returning a response body", async () => {
  let method;
  const response = await handleB2MediaRequest(
    mediaRequest("https://cinema.example/media/sample-feature.mp4", { method: "HEAD" }),
    envFor(),
    async (_url, init) => {
      method = init.method;
      return new Response(null, { status: 200, headers: { "Content-Length": "1234" } });
    }
  );
  assert.equal(method, "HEAD");
  assert.equal(response.status, 200);
  assert.equal(response.body, null);
  assert.equal(response.headers.get("Content-Length"), "1234");
});

test("unapproved or unknown catalogue items never reach B2", async () => {
  let upstreamCalls = 0;
  const item = approvedItem();
  item.rights.status = "pending";
  const response = await handleB2MediaRequest(
    mediaRequest("https://cinema.example/media/sample-feature.mp4"),
    envFor(item),
    async () => { upstreamCalls += 1; return new Response("should not run"); }
  );
  assert.equal(response.status, 404);
  assert.equal(upstreamCalls, 0);
});

test("invalid or multi-range requests are rejected before contacting storage", async () => {
  let upstreamCalls = 0;
  for (const range of ["bytes=0-1,4-5", "bytes=abc", "bytes=-", "items=0-1"]) {
    const response = await handleB2MediaRequest(
      mediaRequest("https://cinema.example/media/sample-feature.mp4", { headers: { Range: range } }),
      envFor(),
      async () => { upstreamCalls += 1; return new Response(); }
    );
    assert.equal(response.status, 416);
  }
  assert.equal(upstreamCalls, 0);
});

test("redirects from B2 are blocked and storage failures are hidden behind a generic response", async () => {
  const response = await handleB2MediaRequest(
    mediaRequest("https://cinema.example/media/sample-feature.mp4"),
    envFor(),
    async () => new Response(null, { status: 302, headers: { Location: "https://outside.example/video" } })
  );
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /outside\.example/);
});


test("territory declarations are enforced against Cloudflare country codes", () => {
  assert.equal(territoryAllowsRequest("Egypt", "EG"), true);
  assert.equal(territoryAllowsRequest("EG", "EG"), true);
  assert.equal(territoryAllowsRequest("Egypt; Saudi Arabia", "EG"), true);
  assert.equal(territoryAllowsRequest("Egypt; Saudi Arabia", "SA"), true);
  assert.equal(territoryAllowsRequest("Egypt", "SA"), false);
  assert.equal(territoryAllowsRequest("Worldwide", "SA"), true);
  assert.equal(territoryAllowsRequest("Egypt", undefined), false);
  assert.equal(territoryAllowsRequest("Egypt", "unknown"), false);
});

test("B2 playback is denied outside the licensed territory or when location is unavailable", async () => {
  let upstreamCalls = 0;
  const outside = await handleB2MediaRequest(
    mediaRequest("https://cinema.example/media/sample-feature.mp4", undefined, "SA"),
    envFor(),
    async () => { upstreamCalls += 1; return new Response("should not run"); }
  );
  const unknown = await handleB2MediaRequest(
    mediaRequest("https://cinema.example/media/sample-feature.mp4", undefined, null),
    envFor(),
    async () => { upstreamCalls += 1; return new Response("should not run"); }
  );
  assert.equal(outside.status, 403);
  assert.equal(unknown.status, 403);
  assert.equal(upstreamCalls, 0);
});

test("without B2 configuration the handler leaves local static assets untouched", async () => {
  const request = mediaRequest("https://cinema.example/media/local-test.mp4");
  const response = await handleB2MediaRequest(request, {
    ASSETS: { fetch: async () => new Response("local asset") }
  }, async () => { throw new Error("B2 must not be called"); });
  assert.equal(response, null);
});

test("poster, subtitle, and non-catalogue paths remain on static assets", async () => {
  let upstreamCalls = 0;
  const poster = await handleB2MediaRequest(
    mediaRequest("https://cinema.example/media/poster.jpg"),
    envFor(),
    async () => { upstreamCalls += 1; return new Response(); }
  );
  const subtitle = await handleB2MediaRequest(
    mediaRequest("https://cinema.example/media/sample-feature-ar.vtt"),
    envFor(),
    async () => { upstreamCalls += 1; return new Response(); }
  );
  assert.equal(poster, null);
  assert.equal(subtitle, null);
  assert.equal(upstreamCalls, 0);
});
