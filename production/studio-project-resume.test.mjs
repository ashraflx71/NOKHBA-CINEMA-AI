import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../studio.html", import.meta.url), "utf8");

test("saved studio projects retain all editable production settings", () => {
  assert.match(html, /version:\s*2/);
  assert.match(html, /data,\s*script/);
  for (const field of ["title", "topic", "type", "duration", "ratio", "style", "language"]) {
    assert.match(html, new RegExp(field + ":"));
  }
});

test("opening a saved project restores its form fields and generated script", () => {
  for (const id of [
    "videoTitle", "videoTopic", "videoType", "videoDuration",
    "videoRatio", "videoStyle", "videoLanguage"
  ]) {
    assert.ok(html.includes(id), "missing saved field " + id);
  }
  assert.match(html, /field\.value\s*=\s*value/);
  assert.match(html, /scriptOutputVersion\s*\+=\s*1/);
  assert.match(html, /typeof project\.script === "string"/);
});

test("legacy projects remain openable and restored select values are allowlisted", () => {
  assert.match(html, /:\s*\{\s*title:\s*project\.title\s*\}/);
  assert.match(html, /Array\.from\(field\.options\)\.some\(option\s*=>\s*option\.value\s*===\s*value\)/);
});

test("project titles continue to render as text rather than executable HTML", () => {
  assert.match(html, /title\.textContent\s*=\s*project\.title/);
  assert.doesNotMatch(html, /item\.innerHTML\s*=\s*project\.title/);
});
