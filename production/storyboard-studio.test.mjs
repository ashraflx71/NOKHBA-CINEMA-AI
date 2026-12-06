import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const page = readFileSync(new URL("../storyboard.html", import.meta.url), "utf8");
const studio = readFileSync(new URL("../studio.html", import.meta.url), "utf8");

test("storyboard editor exposes the main project and scene controls", () => {
  for (const id of ["title", "brief", "duration", "count", "scenes", "prepare", "build", "result", "download", "copy", "save"]) {
    assert.match(page, new RegExp('id="' + id + '"'));
  }
  assert.match(page, /\.\/production\/production-jobs\.mjs/);
  assert.match(page, /\.\/production\/storyboard-engine\.mjs/);
  assert.match(studio, /href="storyboard\.html"/);
});

test("embedded storyboard module has valid JavaScript syntax", () => {
  const match = page.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(match, "Expected one module script in storyboard.html");
  const checked = spawnSync(process.execPath, ["--check", "--input-type=module"], {
    input: match[1],
    encoding: "utf8"
  });
  assert.equal(checked.status, 0, checked.stderr || checked.stdout);
});

test("storyboard editor does not add provider calls or secret fields", () => {
  assert.doesNotMatch(page, /fetch\s*\(|XMLHttpRequest|Authorization\s*:|api[_-]?key|password/i);
  assert.match(page, /حفظ المسودة على هذا الجهاز/);
  assert.match(page, /لا تولّد صورًا أو صوتًا أو فيديو/);
  assert.match(page, /let lastTitle = ""/);
  assert.match(page, /function disableOutput\(message\)/);
  assert.match(page, /const draftPrefix = "nokhba_cinema_storyboard_draft:"/);
  assert.match(page, /id="savedDrafts"/);
  assert.match(page, /lastTitle=draft\.title/);
  assert.match(page, /localStorage\.setItem\(draftPrefix\+id/);
});
