import test from "node:test";
import assert from "node:assert/strict";
import { getArchiveEmbedUrl, initCinemaPlayerBridge } from "../cinema-player-bridge.mjs";

test("never creates an external Archive playback URL", () => {
  for (const selection of [
    null,
    "sample-film",
    { identifier: "sample.film_2024", license: "https://creativecommons.org/licenses/by/4.0/" },
    { identifier: "sample-film", license: "https://creativecommons.org/licenses/by/4.0/" }
  ]) assert.equal(getArchiveEmbedUrl(selection), null);
});

test("legacy bridge does not mutate the homepage player", () => {
  const iframe = { src: "/assets/player-placeholder.svg", title: "default" };
  const heading = { textContent: "Default film" };
  const elements = new Map([
    ["#watch .player-frame iframe", iframe],
    ["#watch .player-info h3", heading]
  ]);
  const documentRef = { querySelector: selector => elements.get(selector) || null };
  const storage = { getItem: () => JSON.stringify({
    identifier: "verified_sample",
    title: "Selected film",
    license: "https://creativecommons.org/licenses/by/4.0/"
  }) };
  assert.equal(initCinemaPlayerBridge({ documentRef, storage }), false);
  assert.equal(iframe.src, "/assets/player-placeholder.svg");
  assert.equal(iframe.title, "default");
  assert.equal(heading.textContent, "Default film");
});
