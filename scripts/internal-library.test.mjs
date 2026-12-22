import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const catalog = JSON.parse(await readFile(new URL("../library/catalog.json", import.meta.url), "utf8"));
const page = await readFile(new URL("../movies.html", import.meta.url), "utf8");

test("catalog defines every requested library section", () => {
  const ids = catalog.categories.map((category) => category.id);
  for (const id of ["arabic-films", "arabic-series", "masr-theatre", "documentaries", "animation"]) {
    assert.ok(ids.includes(id), "missing category: " + id);
  }
  assert.deepEqual(catalog.items, [], "new catalog must not invent unlicensed titles");
});

test("public library page has no external viewing providers or iframe embeds", () => {
  assert.doesNotMatch(page, /<iframe|youtube\.com|archive\.org|video\.blender\.org|wikimedia\.org|commons\.wikimedia/i);
  assert.match(page, /fetch\("\.\/library\/catalog\.json"/);
});

test("playback is gated by approval and same-site media paths", () => {
  assert.match(page, /rights\.status==="approved"/);
  assert.match(page, /startsWith\("\/media\/"\)/);
  assert.match(page, /new URL\(value,location\.origin\)/);
  assert.match(page, /url\.pathname\.startsWith\("\/media\/"\)/, "normalized paths must remain inside /media/");
  assert.match(page, /video\.src=safePath\(item\.mediaPath\)/);
});

test("rights gate requires commercial permission, territory, and review evidence", () => {
  assert.match(page, /rights\.commercialUse===true/);
  assert.match(page, /rights\.territory/);
  assert.match(page, /rights\.evidenceRef/);
  assert.match(page, /allowedCategories\.has\(item\.category\)/);
});

test("media paths reject encoded or non-local paths", () => {
  assert.ok(page.includes("A-Za-z0-9._/-"), "media path allowlist must be restrictive");
  assert.ok(page.includes("url.pathname===value"), "encoded or normalized paths must be rejected");
  assert.ok(page.includes('value.split') && page.includes('includes("..")'), "parent traversal must be rejected");
  assert.match(page, /includes\("\.\."\)/);
});
