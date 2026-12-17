import test from "node:test";
import assert from "node:assert/strict";
import { initFamilyFilmsSection } from "../family-films.mjs";

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName;
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.listeners = {};
    this.textContent = "";
    this.parentNode = null;
    this.className = "";
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...children) { children.forEach(child => this.appendChild(child)); }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  click() { this.listeners.click?.({ target: this }); }
  querySelector(selector) {
    if (selector === "[data-family-status]") {
      return this.walk().find(node => node.dataset.familyStatus === "true") || null;
    }
    return null;
  }
  walk() {
    return this.children.flatMap(child => [child, ...child.walk()]);
  }
}

function createHarness({ storage, initialSelection = false } = {}) {
  const documentRef = {
    inserted: null,
    createElement(tag) { return new FakeElement(tag, this); },
    createTextNode(text) { const node = new FakeElement("#text", this); node.textContent = text; return node; },
    querySelector(selector) {
      if (selector === "#watch") return watch;
      if (selector === "#watch .player-panel") return playerPanel;
      if (selector === "[data-nokhba-family-films]") return this.inserted;
      return null;
    }
  };
  const watch = new FakeElement("section", documentRef);
  const parent = new FakeElement("div", documentRef);
  const playerPanel = new FakeElement("div", documentRef);
  playerPanel.className = "player-panel";
  playerPanel.parentNode = parent;
  parent.children.push(playerPanel);
  parent.insertBefore = (node, before) => {
    node.parentNode = parent;
    const index = parent.children.indexOf(before);
    parent.children.splice(index < 0 ? 0 : index, 0, node);
    documentRef.inserted = node;
  };
  const saved = [];
  const activeStorage = storage || {
    setItem(key, value) { saved.push([key, value]); }
  };
  return { documentRef, playerPanel, parent, storage: activeStorage, saved };
}

test("renders the family film section before the real homepage player", () => {
  const harness = createHarness();
  const section = initFamilyFilmsSection({
    documentRef: harness.documentRef,
    storage: harness.storage,
    navigate: () => {}
  });

  assert.ok(section);
  assert.equal(harness.parent.children[0], section);
  assert.equal(section.dataset.nokhbaFamilyFilms, "true");
  assert.match(section.walk().map(node => node.textContent).join(" "), /أفلام مناسبة للعائلات/);
  assert.match(section.walk().map(node => node.textContent).join(" "), /Spring/);
  assert.equal(section.walk().find(node => node.tagName === "img").alt.includes("Spring"), true);
});

test("watch button stores only the fixed reviewed Spring selection and navigates to homepage player", () => {
  const harness = createHarness();
  let destination = "";
  const section = initFamilyFilmsSection({
    documentRef: harness.documentRef,
    storage: harness.storage,
    navigate: url => { destination = url; }
  });
  const button = section.walk().find(node => node.tagName === "button");

  button.click();

  assert.equal(harness.saved.length, 1);
  assert.equal(harness.saved[0][0], "nokhbaCinemaHomeSelection");
  const selection = JSON.parse(harness.saved[0][1]);
  assert.deepEqual(selection, {
    provider: "commons",
    identifier: "Spring_-_Blender_Open_Movie.webm",
    title: "Spring",
    license: "https://creativecommons.org/licenses/by/4.0/"
  });
  assert.equal(destination, "./index.html#watch");
});

test("reports storage failures without navigating", () => {
  const harness = createHarness({
    storage: { setItem() { throw new Error("storage blocked"); } }
  });
  let navigated = false;
  const section = initFamilyFilmsSection({
    documentRef: harness.documentRef,
    storage: harness.storage,
    navigate: () => { navigated = true; }
  });
  section.walk().find(node => node.tagName === "button").click();

  assert.equal(navigated, false);
  assert.match(section.querySelector("[data-family-status]").textContent, /تعذر حفظ اختيار الفيلم/);
});

test("does not render a duplicate family film section", () => {
  const harness = createHarness();
  const first = initFamilyFilmsSection({
    documentRef: harness.documentRef,
    storage: harness.storage,
    navigate: () => {}
  });
  const second = initFamilyFilmsSection({
    documentRef: harness.documentRef,
    storage: harness.storage,
    navigate: () => {}
  });
  assert.ok(first);
  assert.equal(second, null);
});
