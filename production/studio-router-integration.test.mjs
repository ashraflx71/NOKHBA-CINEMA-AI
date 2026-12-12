import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("studio loads the offline classifier and exposes a manual classification action", async () => {
  const html = await readFile(new URL("../studio.html", import.meta.url), "utf8");
  assert.match(html, /<script type="module" src="\.\/production\/studio-router-ui\.mjs"><\/script>/);
  const module = await readFile(new URL("./studio-router-ui.mjs", import.meta.url), "utf8");
  assert.match(module, /classifyProductionIdea/);
  assert.match(module, /\.\/auto-production-router\.mjs/);
  assert.match(html, /id=["']classifyIdeaButton["']/);
  assert.match(html, /id=["']classificationStatus["']/);
});

test("studio offers all four supported automatic production categories", async () => {
  const html = await readFile(new URL("../studio.html", import.meta.url), "utf8");
  for (const category of ["advertisement", "cartoon", "documentary", "islamic-education"]) {
    assert.match(html, new RegExp('option value="' + category + '"'));
  }
});

test("studio clearly distinguishes classification from actual media generation", async () => {
  const module = await readFile(new URL("./studio-router-ui.mjs", import.meta.url), "utf8");
  assert.match(module, /لم يتم الاتصال بمزود ذكاء اصطناعي ولم يتم إنشاء صور أو فيديو/);
});
