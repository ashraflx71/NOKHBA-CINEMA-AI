import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const catalog = JSON.parse(await readFile(new URL("../library/catalog.json", import.meta.url), "utf8"));
const legacyPage = await readFile(new URL("../movies.html", import.meta.url), "utf8");
const libraryPage = await readFile(new URL("../licensed-library.html", import.meta.url), "utf8");
const videosPage = await readFile(new URL("../videos.html", import.meta.url), "utf8");

test("existing cinema player and legal source controls remain on the original movies page", () => {
  assert.match(legacyPage, /id="nokhbaPlayer"/);
  assert.match(legacyPage, /function playEmbedded\(url,title\)/);
  assert.doesNotMatch(legacyPage, /youtube|ytimg|data-play-youtube/i);
  assert.doesNotMatch(legacyPage, /data-play-peertube|homePeerTubeIds/);
  assert.match(legacyPage, /licensed-library\.html/);
  assert.match(legacyPage, /المشاهدة معلّقة حتى توثيق الحقوق/);
});

test("the rights-gated catalog defines requested sections and starts empty", () => {
  const ids = catalog.categories.map((category) => category.id);
  for (const id of ["western", "arabic-films", "arabic-series", "masr-theatre", "documentaries", "animation"]) {
    assert.ok(ids.includes(id), "missing category: " + id);
  }
  assert.deepEqual(catalog.items, [], "catalog must not invent unlicensed titles");
  assert.match(libraryPage, /fetch\("\.\/library\/catalog\.json"/);
});

test("the separate rights-gated library has no external viewing providers or iframe embeds", () => {
  assert.doesNotMatch(libraryPage, /<iframe|youtube\.com|archive\.org|video\.blender\.org|wikimedia\.org|commons\.wikimedia/i);
});

test("playback is gated by approval and same-site media paths", () => {
  assert.match(libraryPage, /rights\.status==="approved"/);
  assert.match(libraryPage, /startsWith\("\/media\/"\)/);
  assert.match(libraryPage, /new URL\(value,location\.origin\)/);
  assert.match(libraryPage, /url\.pathname===value/);
  assert.match(libraryPage, /video\.src=safePath\(item\.mediaPath\)/);
});

test("rights gate requires commercial permission, territory, and review evidence", () => {
  assert.match(libraryPage, /rights\.commercialUse===true/);
  assert.match(libraryPage, /rights\.territory/);
  assert.match(libraryPage, /rights\.evidenceRef/);
  assert.match(libraryPage, /allowedCategories\.has\(item\.category\)/);
});

test("media paths reject encoded or non-local paths", () => {
  assert.ok(libraryPage.includes("A-Za-z0-9._/-"), "media path allowlist must be restrictive");
  assert.ok(libraryPage.includes("url.pathname===value"), "encoded or normalized paths must be rejected");
  assert.ok(libraryPage.includes('value.split') && libraryPage.includes('includes("..")'), "parent traversal must be rejected");
});


test("no catalogue page embeds or links to YouTube", () => {
  assert.doesNotMatch(legacyPage, /youtube\.com|ytimg|data-play-youtube/i);
  assert.doesNotMatch(videosPage, /youtube\.com|ytimg|<iframe/i);
  assert.match(videosPage, /المشاهدة معلّقة حتى توثيق الحقوق/);
});
