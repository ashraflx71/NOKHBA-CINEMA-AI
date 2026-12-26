import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";

const homepage = await readFile(new URL("../index.html", import.meta.url), "utf8");
const serviceWorker = await readFile(new URL("../sw.js", import.meta.url), "utf8");

const artworkByPosition = new Map([
  [1, "foreign-films.svg"],
  [3, "arabic-cinema.svg"],
  [4, "kids-world.svg"],
  [5, "theatre.svg"],
  [6, "universe.svg"],
  [8, "true-stories.svg"],
  [9, "turkish-series.svg"]
]);

test("homepage category artwork matches the final CSS rule for each category", async () => {
  for (const [position, filename] of artworkByPosition) {
    const selector = `#categories .category:nth-child(${position}){`;
    const ruleStart = homepage.lastIndexOf(selector);
    assert.notEqual(ruleStart, -1, `category selector must exist: ${selector}`);
    const ruleEnd = homepage.indexOf("}", ruleStart);
    assert.notEqual(ruleEnd, -1, `category CSS rule must close: ${selector}`);
    const rule = homepage.slice(ruleStart, ruleEnd + 1);
    assert.ok(
      rule.includes(`url('./assets/categories/${filename}')`),
      `category ${position} must use ${filename} in its final CSS rule`
    );
    const info = await stat(new URL(`../assets/categories/${filename}`, import.meta.url));
    assert.ok(info.isFile() && info.size > 0, `artwork asset must exist: ${filename}`);
    assert.ok(
      serviceWorker.includes(`./assets/categories/${filename}`),
      `offline app shell must precache ${filename}`
    );
  }
});

test("categories without dedicated artwork keep a neutral fallback", () => {
  assert.ok(
    homepage.includes("#categories .category:nth-child(2),#categories .category:nth-child(7){background-image:none"),
    "short-film and curated-collection cards must not reuse unrelated category artwork"
  );
});
