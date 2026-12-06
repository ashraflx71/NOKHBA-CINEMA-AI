import test from "node:test";
import assert from "node:assert/strict";
import { preflightStoryboardAssets } from "./asset-preflight.mjs";
import { createProductionJob, canAssembleProductionJob } from "./production-jobs.mjs";

const verifiedAsset = () => ({
  assetId: "asset-video-01",
  kind: "video",
  origin: "licensed",
  rightsStatus: "verified",
  rightsBasis: "license-grant",
  license: "CC BY 4.0",
  sourceUrl: "https://example.org/media",
  evidenceNote: "License page reviewed; reuse and adaptation terms recorded."
});

const scenes = [{ sceneId: "scene-01", assetIds: ["asset-video-01"] }];

test("allows assembly preflight only for referenced assets with complete verified rights evidence", () => {
  const result = preflightStoryboardAssets({ assetLedger: [verifiedAsset()], scenes });
  assert.equal(result.allowed, true);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.assetIds, ["asset-video-01"]);
});

test("blocks pending, restricted, and rejected assets when a scene references them", () => {
  for (const rightsStatus of ["pending", "restricted", "rejected"]) {
    const asset = { ...verifiedAsset(), rightsStatus };
    const result = preflightStoryboardAssets({ assetLedger: [asset], scenes });
    assert.equal(result.allowed, false, rightsStatus);
    assert.deepEqual(result.assetIds, [], "denied preflight must not return assembly candidates");
    assert.ok(result.errors.some(error => error.includes("ليست موثقة")), rightsStatus);
  }
});

test("blocks scene references that do not exist in the asset ledger", () => {
  const result = preflightStoryboardAssets({
    assetLedger: [verifiedAsset()],
    scenes: [{ sceneId: "scene-01", assetIds: ["missing-asset"] }]
  });
  assert.equal(result.allowed, false);
  assert.deepEqual(result.assetIds, []);
  assert.ok(result.errors.some(error => error.includes("غير موجود")));
});

test("requires every scene to have at least one assigned asset", () => {
  const result = preflightStoryboardAssets({
    assetLedger: [verifiedAsset()],
    scenes: [{ sceneId: "scene-01", assetIds: [] }]
  });
  assert.equal(result.allowed, false);
  assert.deepEqual(result.assetIds, []);
  assert.ok(result.errors.some(error => error.includes("أصل واحد على الأقل")));
});

test("rejects malformed rights evidence even when the status says verified", () => {
  const asset = { ...verifiedAsset(), evidenceNote: "" };
  const result = preflightStoryboardAssets({ assetLedger: [asset], scenes });
  assert.equal(result.allowed, false);
  assert.deepEqual(result.assetIds, []);
  assert.ok(result.errors.some(error => error.includes("دليل مراجعة الحقوق")));
});

test("rejects duplicate ledger IDs and duplicate references within a scene", () => {
  const duplicateLedger = preflightStoryboardAssets({
    assetLedger: [verifiedAsset(), verifiedAsset()],
    scenes
  });
  assert.equal(duplicateLedger.allowed, false);
  assert.deepEqual(duplicateLedger.assetIds, []);
  assert.ok(duplicateLedger.errors.some(error => error.includes("لا يتكرر")));

  const duplicateScene = preflightStoryboardAssets({
    assetLedger: [verifiedAsset()],
    scenes: [{ sceneId: "scene-01", assetIds: ["asset-video-01", "asset-video-01"] }]
  });
  assert.equal(duplicateScene.allowed, false);
  assert.deepEqual(duplicateScene.assetIds, []);
  assert.ok(duplicateScene.errors.some(error => error.includes("مكرر داخل المشهد")));
});

test("allows unused pending assets but never includes them in the assembly asset set", () => {
  const pending = {
    assetId: "asset-pending-02",
    kind: "audio",
    origin: "user-provided",
    rightsStatus: "pending"
  };
  const result = preflightStoryboardAssets({ assetLedger: [verifiedAsset(), pending], scenes });
  assert.equal(result.allowed, true);
  assert.deepEqual(result.assetIds, ["asset-video-01"]);
});

test("rejects null input and sparse asset or scene arrays instead of skipping missing entries", () => {
  const nullInput = preflightStoryboardAssets(null);
  assert.equal(nullInput.allowed, false);
  assert.ok(nullInput.errors.length > 0);

  const sparseLedger = [verifiedAsset()];
  sparseLedger.length = 2;
  const ledgerResult = preflightStoryboardAssets({ assetLedger: sparseLedger, scenes });
  assert.equal(ledgerResult.allowed, false);
  assert.deepEqual(ledgerResult.assetIds, []);
  assert.ok(ledgerResult.errors.some(error => error.includes("خانة فارغة")));

  const sparseScenes = [scenes[0]];
  sparseScenes.length = 2;
  const scenesResult = preflightStoryboardAssets({ assetLedger: [verifiedAsset()], scenes: sparseScenes });
  assert.equal(scenesResult.allowed, false);
  assert.deepEqual(scenesResult.assetIds, []);
  assert.ok(scenesResult.errors.some(error => error.includes("مشهد مفقود")));
});

test("production assembly gate requires a storyboard-stage job and matching draft storyboard", () => {
  const job = createProductionJob({
    jobId: "job-asset-gate-01",
    projectId: "cinema-demo",
    appId: "nokhba-cinema-ai",
    contentType: "short-film",
    locale: "ar",
    brief: "مشهد توضيحي تجريبي.",
    audience: "العائلة",
    targetDurationSeconds: 10,
    aspectRatio: "16:9",
    assetLedger: [verifiedAsset()]
  });
  const storyboard = { jobId: job.jobId, status: "draft", scenes: [{ sceneId: "scene-01", assetIds: ["asset-video-01"] }] };

  assert.equal(canAssembleProductionJob(job, storyboard).allowed, false);
  job.status = "storyboard";
  assert.equal(canAssembleProductionJob(job, { ...storyboard, jobId: "another-job" }).allowed, false);
  assert.equal(canAssembleProductionJob(job, storyboard).allowed, true);
});
