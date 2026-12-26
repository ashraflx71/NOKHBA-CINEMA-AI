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

test("homepage category artwork matches the intended category order", async () => {
  for (const [position, filename] of artworkByPosition) {
    const selector = new RegExp(
      String.raw`#categories\\s+\\.category:nth-child\\(${position}\\)\\s*\\{[^}]*background-image:[^}]*url\\(['"]?\\./assets/categories/${filename.replace(".", "\\\\.")}['"]?\\)[^}]*\\}`
    );
    assert.match(homepage, selector, `category ${position} must use ${filename}`);
    const asset = new URL(`../assets/categories/${filename}`, import.meta.url);
    const info = await stat(asset);
    assert.ok(info.isFile() && info.size > 0, `artwork asset must exist: ${filename}`);
    assert.ok(
      serviceWorker.includes(`./assets/categories/${filename}`),
      `offline app shell must precache ${filename}`
    );
  }
});

test("categories without dedicated artwork do not receive a misleading film image", () => {
  for (const position of [2, 7]) {
    const rule = homepage.match(new RegExp(
      String.raw`#categories\\s+\\.category:nth-child\\(${position}\\)[^\\{]*\\{([^}]*)\\}`
    ));
    assert.ok(rule, `category ${position} must have an explicit neutral fallback`);
    assert.match(rule[1], /background-image:\\s*none/);
  }
});
