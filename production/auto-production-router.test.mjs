import test from "node:test";
import assert from "node:assert/strict";
import { classifyProductionIdea, createAutomaticProductionPlan } from "./auto-production-router.mjs";

test("routes Arabic advertisement ideas automatically", () => {
  const result = classifyProductionIdea("إعلان تسويقي لمنتج جديد مع عرض خاص");
  assert.equal(result.contentType, "advertisement");
  assert.equal(result.requiresClarification, false);
  assert.equal(result.defaults.aspectRatio, "9:16");
});

test("routes English cartoon ideas automatically", () => {
  const result = classifyProductionIdea("Create an animated cartoon for children with a friendly character");
  assert.equal(result.contentType, "cartoon");
  assert.equal(result.locale, "en");
});

test("routes documentary ideas automatically", () => {
  const result = classifyProductionIdea("فيلم وثائقي عن تاريخ مدينة الإسكندرية");
  assert.equal(result.contentType, "documentary");
});

test("routes Islamic educational ideas automatically", () => {
  const result = classifyProductionIdea("فيلم تعليمي إسلامي عن السيرة النبوية والحديث");
  assert.equal(result.contentType, "islamic-education");
});

test("does not guess when the idea is ambiguous", () => {
  const result = classifyProductionIdea("مشهد هادئ في مكان بعيد");
  assert.equal(result.contentType, null);
  assert.equal(result.requiresClarification, true);
});

test("creates a draft plan without activating providers or generating media", () => {
  const result = createAutomaticProductionPlan("إعلان لمنتج جديد مع خصم");
  assert.equal(result.status, "draft");
  assert.equal(result.providerCallsEnabled, false);
  assert.equal(result.mediaGenerated, false);
});

test("rejects empty and oversized ideas", () => {
  assert.throws(() => classifyProductionIdea("  "), TypeError);
  assert.throws(() => classifyProductionIdea("x".repeat(6001)), TypeError);
});

test("does not mistake an English substring for a standalone ad keyword", () => {
  const result = classifyProductionIdea("A wholesale market opens at dawn");
  assert.equal(result.contentType, null);
  assert.equal(result.requiresClarification, true);
});
