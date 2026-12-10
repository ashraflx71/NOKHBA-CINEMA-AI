import test from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

test("routes script endpoint to the server-side adapter", async () => {
  const request = new Request("https://cinema.example/api/video/script", {
    method: "GET",
    headers: { origin: "https://cinema.example" },
  });
  const response = await worker.fetch(request, {
    CINEMA_FRONTEND_ORIGINS: "https://cinema.example",
  });
  assert.equal(response.status, 405);
  assert.match(response.headers.get("content-type"), /application\/json/);
});

test("does not turn unknown API paths into static assets", async () => {
  let assetsCalled = false;
  const response = await worker.fetch(
    new Request("https://cinema.example/api/not-real"),
    { ASSETS: { fetch: async () => { assetsCalled = true; return new Response("asset"); } } },
  );
  assert.equal(response.status, 404);
  assert.equal(assetsCalled, false);
});

test("forwards ordinary website requests to static assets", async () => {
  const request = new Request("https://cinema.example/ai-studio.html");
  const response = await worker.fetch(request, {
    ASSETS: { fetch: async (received) => new Response(new URL(received.url).pathname) },
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/ai-studio.html");
});
