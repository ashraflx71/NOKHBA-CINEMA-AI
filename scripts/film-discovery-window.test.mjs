import test from "node:test";
import assert from "node:assert/strict";
import { DAILY_DISCOVERY_CATEGORIES, getDailyDiscoveryWindow, resolveDiscoveryWindow } from "./film-discovery-window.mjs";

test("anchors the first daily batch at page one on the project baseline date", () => {
  assert.deepEqual(getDailyDiscoveryWindow("2026-12-25T23:59:00Z"), {
    dayIndex: 0,
    category: "feature-films",
    startPage: 1,
  });
});

test("advances one category per UTC calendar day without consuming extra pages", () => {
  assert.deepEqual(getDailyDiscoveryWindow("2026-12-26T02:00:00Z"), {
    dayIndex: 1,
    category: "wildlife",
    startPage: 1,
  });
  assert.deepEqual(getDailyDiscoveryWindow("2027-01-10T23:59:00Z"), {
    dayIndex: 16,
    category: "tuna-fisheries",
    startPage: 1,
  });
});

test("advances the page window only after a full 17-day category cycle", () => {
  assert.deepEqual(getDailyDiscoveryWindow("2027-01-11T00:00:00Z"), {
    dayIndex: 17,
    category: "feature-films",
    startPage: 21,
  });
  assert.deepEqual(getDailyDiscoveryWindow("2027-01-28T00:00:00Z"), {
    dayIndex: 34,
    category: "feature-films",
    startPage: 41,
  });
});

test("pushes and repeated manual runs on the same day resolve to the same automatic window", () => {
  const first = resolveDiscoveryWindow({ category: "auto", now: "2026-12-28T05:15:00Z" });
  const second = resolveDiscoveryWindow({ category: "auto", now: "2026-12-28T19:40:00Z" });
  assert.deepEqual(first, second);
});

test("manual category and page overrides remain explicit and bounded", () => {
  assert.deepEqual(resolveDiscoveryWindow({ category: "tuna-fisheries", startPage: "37" }), {
    category: "tuna-fisheries",
    startPage: 37,
    dayIndex: null,
  });
  assert.throws(() => resolveDiscoveryWindow({ category: "unknown" }), /Unsupported discovery category/);
  assert.throws(() => resolveDiscoveryWindow({ category: "auto", startPage: "0" }), /positive integer/);
  assert.throws(() => resolveDiscoveryWindow({ category: "auto", startPage: "1000000" }), /positive integer/);
});

test("category rotation covers the intended 17 discovery slots", () => {
  assert.equal(DAILY_DISCOVERY_CATEGORIES.length, 19);
  assert.equal(DAILY_DISCOVERY_CATEGORIES[16], "tuna-fisheries");
  assert.equal(DAILY_DISCOVERY_CATEGORIES[17], "universe-nature");
  assert.equal(DAILY_DISCOVERY_CATEGORIES[18], "agriculture-food");
});
