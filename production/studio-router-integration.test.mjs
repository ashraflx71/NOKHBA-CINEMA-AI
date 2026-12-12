import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("studio loads the offline classifier and exposes a manual classification action", async () => {
  const html = await readFile(new URL("../studio.html", import.meta.url), "utf8");
  assert.match(html, /import\s*\{\s*classifyProductionIdea\s*\}\s*from\s*["']\.\/production\/auto-production-router\.mjs["']/);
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
  const html = await readFile(new URL("../studio.html", import.meta.url), "utf8");
  assert.match(html, /لم يتم الاتصال بمزود ذكاء اصطناعي ولم يتم إنشاء صور أو فيديو/);
});
