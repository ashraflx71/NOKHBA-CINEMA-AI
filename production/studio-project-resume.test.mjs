import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../studio.html", import.meta.url), "utf8");
const browserScript = html.match(/<script>\s*([\s\S]*?)<\/script>/i)?.[1];

function createStudioSandbox(initialProjects = []) {
  const elements = new Map();
  const selectOptions = {
    videoType: ["documentary", "advertisement", "cartoon", "islamic-education"],
    videoDuration: ["15 ثانية", "30 ثانية", "45 ثانية", "60 ثانية"],
    videoRatio: ["9:16", "16:9", "1:1"],
    videoStyle: ["سينمائي واقعي", "وثائقي احترافي", "طبيعة فائقة الواقعية"],
    videoLanguage: ["العربية الفصحى", "الإنجليزية", "بدون تعليق صوتي"]
  };
  const makeElement = (tagName = "div", id = "") => ({
    id,
    tagName: tagName.toUpperCase(),
    value: "",
    textContent: "",
    dataset: {},
    files: [],
    options: (selectOptions[id] || []).map(value => ({ value })),
    children: [],
    listeners: {},
    addEventListener(type, callback) { this.listeners[type] = callback; },
    append(...nodes) { this.children.push(...nodes); },
    appendChild(node) { this.children.push(node); return node; },
    scrollIntoView() {},
    remove() {},
    select() {},
    click() {},
    set innerHTML(value) { this._innerHTML = value; this.children = []; },
    get innerHTML() { return this._innerHTML || ""; }
  });
  const document = {
    getElementById(id) {
      if (!elements.has(id)) {
        const tag = id === "videoTopic" ? "textarea"
          : selectOptions[id] ? "select"
          : "input";
        elements.set(id, makeElement(tag, id));
      }
      return elements.get(id);
    },
    createElement(tag) { return makeElement(tag); },
    body: makeElement("body"),
    execCommand() { return true; }
  };
  const store = new Map();
  if (initialProjects.length) store.set("nokhba_cinema_projects", JSON.stringify(initialProjects));
  const localStorage = {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(key, String(value)); }
  };
  const sandbox = {
    document, localStorage, Date, JSON, Object, Array, String, Math,
    alert() {}, confirm() { return true; },
    URL: { createObjectURL() { return "blob:test"; }, revokeObjectURL() {} },
    Blob: class Blob {}
  };
  vm.runInNewContext(browserScript, sandbox, { timeout: 1000 });
  return { sandbox, document, store, get: id => document.getElementById(id) };
}

test("saving then reopening restores every setting and script after the form changes", () => {
  const app = createStudioSandbox();
  const values = {
    videoTitle: "رحلة المعرفة",
    videoTopic: "قصة عن أهمية العلم",
    videoType: "documentary",
    videoDuration: "45 ثانية",
    videoRatio: "16:9",
    videoStyle: "وثائقي احترافي",
    videoLanguage: "العربية الفصحى"
  };
  for (const [id, value] of Object.entries(values)) app.get(id).value = value;
  app.sandbox.createScript();
  const savedScript = app.get("scriptOutput").textContent;
  app.sandbox.saveProject();

  const stored = JSON.parse(app.store.get("nokhba_cinema_projects"));
  assert.equal(stored[0].version, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(stored[0].data)), {
    title: values.videoTitle,
    topic: values.videoTopic,
    type: values.videoType,
    duration: values.videoDuration,
    ratio: values.videoRatio,
    style: values.videoStyle,
    language: values.videoLanguage
  });
  assert.equal(stored[0].script, savedScript);

  for (const id of Object.keys(values)) app.get(id).value = "changed";
  app.get("classificationStatus").textContent = "اقتراح قديم";
  app.get("classificationStatus").dataset.state = "success";

  const libraryItem = app.get("projectLibrary").children[0];
  libraryItem.children[2].listeners.click();

  for (const [id, value] of Object.entries(values)) assert.equal(app.get(id).value, value, id);
  assert.equal(app.get("scriptOutput").textContent, savedScript);
  assert.equal(app.get("classificationStatus").dataset.state, "idle");
  assert.match(app.get("classificationStatus").textContent, /اضغط/);
});

test("legacy projects remain openable and unsupported select values are ignored", () => {
  const legacy = { id: 1, title: "مشروع قديم", date: "قديم", script: "سيناريو قديم" };
  const app = createStudioSandbox([legacy]);
  app.get("videoTopic").value = "لا يتغير";
  app.get("videoType").value = "documentary";
  app.sandbox.renderLibrary();
  app.get("projectLibrary").children[0].children[2].listeners.click();
  assert.equal(app.get("videoTitle").value, "مشروع قديم");
  assert.equal(app.get("videoTopic").value, "لا يتغير");
  assert.equal(app.get("scriptOutput").textContent, "سيناريو قديم");

  const unsupported = {
    id: 2, title: "اختبار", date: "اليوم",
    data: { title: "اختبار", type: "unsupported-type" },
    script: "نص"
  };
  const appWithInvalidOption = createStudioSandbox([unsupported]);
  appWithInvalidOption.get("videoType").value = "cartoon";
  appWithInvalidOption.sandbox.renderLibrary();
  appWithInvalidOption.get("projectLibrary").children[0].children[2].listeners.click();
  assert.equal(appWithInvalidOption.get("videoType").value, "cartoon");
});

test("project titles continue to render as text rather than executable HTML", () => {
  assert.match(html, /title\.textContent\s*=\s*project\.title/);
  assert.doesNotMatch(html, /item\.innerHTML\s*=\s*project\.title/);
});


test("offline script creates a timed four-scene storyboard without claiming media generation", () => {
  const app = createStudioSandbox();
  app.get("videoTitle").value = "رحلة المعرفة";
  app.get("videoTopic").value = "فكرة عن أهمية العلم";
  app.get("videoDuration").value = "30 ثانية";
  app.sandbox.createScript();
  const output = app.get("scriptOutput").textContent;

  assert.match(output, /المشهد الأول — الافتتاح/);
  assert.match(output, /المشهد الثاني — بناء الفكرة/);
  assert.match(output, /المشهد الثالث — النقطة الرئيسية/);
  assert.match(output, /المشهد الأخير — الخاتمة/);
  assert.match(output, /00:00 — 00:06/);
  assert.match(output, /00:27 — 00:30/);
  assert.match(output, /صوراً وأصواتاً أصلية أو مرخصة/);
  assert.match(output, /لا ينشئ صوراً أو فيديو أو صوتاً/);
});
