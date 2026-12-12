import test from "node:test";
import assert from "node:assert/strict";
import { classifyProductionIdea, createAutomaticProductionPlan } from "./auto-production-router.mjs";

test("classifies Arabic advertising ideas", () => {
  const result = classifyProductionIdea("إعلان تسويقي لمنتج جديد مع عرض خاص");
  assert.equal(result.contentType, "advertisement");
  assert.equal(result.requiresClarification, false);
  assert.equal(result.defaults.aspectRatio, "9:16");
});

test("classifies English cartoon ideas", () => {
  const result = classifyProductionIdea("Create an animated cartoon for children with a friendly character");
  assert.equal(result.contentType, "cartoon");
  assert.equal(result.locale, "en");
});

test("classifies documentary ideas", () => {
  assert.equal(classifyProductionIdea("فيلم وثائقي عن تاريخ مدينة الإسكندرية").contentType, "documentary");
});

test("classifies Islamic education ideas", () => {
  assert.equal(classifyProductionIdea("فيديو تعليمي عن القرآن والحديث والسيرة النبوية").contentType, "islamic-education");
});

test("asks for clarification when signals are weak or conflicting", () => {
  const result = classifyProductionIdea("أريد فيلماً جميلاً عن الحياة");
  assert.equal(result.contentType, null);
  assert.equal(result.requiresClarification, true);
});

test("normalizes Arabic diacritics and alef variants", () => {
  assert.equal(classifyProductionIdea("إِعْلَان عن مُنْتَج").contentType, "advertisement");
});

test("rejects invalid and oversized ideas", () => {
  assert.throws(() => classifyProductionIdea(" "), TypeError);
  assert.throws(() => classifyProductionIdea("x".repeat(6001)), TypeError);
});

test("production plans never enable provider calls or claim media was generated", () => {
  const plan = createAutomaticProductionPlan("إعلان تسويقي لمنتج جديد");
  assert.equal(plan.status, "draft");
  assert.equal(plan.providerCallsEnabled, false);
  assert.equal(plan.mediaGenerated, false);
});
