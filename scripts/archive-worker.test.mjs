import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../worker.mjs";

function makeEnv() {
  return { ASSETS: { fetch: async () => new Response("asset") } };
}

test("search proxies only to the fixed Archive endpoint and filters returned identifiers", async () => {
  let calledUrl;
  const handler = createHandler(async (input) => {
    calledUrl = new URL(input);
    return Response.json({ response: { docs: [
      { identifier: "film-1", title: "Film", year: 2020, description: "A story" },
      { identifier: "../bad", title: "Bad" },
    ] } });
  });
  const response = await handler(new Request("https://cinema.example/api/archive/search?q=space%20documentary&category=documentary"), makeEnv());
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(calledUrl.origin, "https://archive.org");
  assert.equal(calledUrl.pathname, "/advancedsearch.php");
  assert.match(calledUrl.searchParams.get("q"), /^mediatype:movies AND/);
  assert.equal(calledUrl.searchParams.get("rows"), "18");
  assert.deepEqual(body.response.docs.map((item) => item.identifier), ["film-1"]);
});

test("search rejects empty terms and unsupported categories without upstream calls", async () => {
  let calls = 0;
  const handler = createHandler(async () => { calls += 1; return Response.json({}); });
  const empty = await handler(new Request("https://cinema.example/api/archive/search?q=%20"), makeEnv());
  const category = await handler(new Request("https://cinema.example/api/archive/search?q=space&category=unknown"), makeEnv());
  assert.equal(empty.status, 400);
  assert.equal(category.status, 400);
  assert.equal(calls, 0);
});

test("metadata proxy validates identifiers and returns only required metadata fields", async () => {
  let calledUrl;
  const handler = createHandler(async (input) => {
    calledUrl = new URL(input);
    return Response.json({ metadata: {
      mediatype: "movies",
      licenseurl: "https://creativecommons.org/licenses/by/4.0/",
      title: "Film",
      year: "2021",
      private_note: "not forwarded",
    } });
  });
  const bad = await handler(new Request("https://cinema.example/api/archive/metadata/%2Fetc%2Fpasswd"), makeEnv());
  assert.equal(bad.status, 400);
  const good = await handler(new Request("https://cinema.example/api/archive/metadata/film-1"), makeEnv());
  const body = await good.json();
  assert.equal(good.status, 200);
  assert.equal(calledUrl.origin, "https://archive.org");
  assert.equal(calledUrl.pathname, "/metadata/film-1");
  assert.equal(body.metadata.licenseurl, "https://creativecommons.org/licenses/by/4.0/");
  assert.equal("private_note" in body.metadata, false);
});

test("rejects non-GET archive requests and serves other paths from static assets", async () => {
  const handler = createHandler(async () => { throw new Error("unexpected upstream call"); });
  const post = await handler(new Request("https://cinema.example/api/archive/search", { method: "POST" }), makeEnv());
  assert.equal(post.status, 405);
  const asset = await handler(new Request("https://cinema.example/movies.html"), makeEnv());
  assert.equal(await asset.text(), "asset");
});
