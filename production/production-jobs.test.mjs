import test from "node:test";
import assert from "node:assert/strict";
import { createProductionJob, validateProductionJob, canPreparePublicRelease } from "./production-jobs.mjs";

const base = {
  jobId: "job-2026-0001",
  projectId: "cinema-demo",
  appId: "nokhba-cinema-ai",
  contentType: "cartoon",
  locale: "ar",
  brief: "قصة كرتونية أصلية عن التعاون.",
  audience: "العائلة والأطفال",
  targetDurationSeconds: 60,
  aspectRatio: "16:9"
};

test("creates a safe draft with no providers enabled by assumption", () => {
  const job = createProductionJob(base, new Date("2026-12-04T12:00:00.000Z"));
  assert.equal(job.status, "draft");
  assert.deepEqual(job.providerPlan, []);
  assert.deepEqual(validateProductionJob(job), []);
});

test("rejects unsupported apps and malformed durations", () => {
  const job = createProductionJob(base);
  job.appId = "unknown-app";
  job.targetDurationSeconds = 0;
  assert.ok(validateProductionJob(job).some(error => error.includes("appId")));
  assert.ok(validateProductionJob(job).some(error => error.includes("targetDurationSeconds")));
});

test("prevents enabling a provider before free-tier verification", () => {
  const job = createProductionJob(base);
  job.providerPlan = [{ capability: "video", provider: "example", model: "demo", freeTierVerified: false, enabled: true }];
  assert.ok(validateProductionJob(job).some(error => error.includes("free-tier verification")));
});

test("blocks public release until rights and quality checks pass", () => {
  const job = createProductionJob(base);
  job.status = "ready";
  job.assetLedger = [{ assetId: "clip-1", kind: "video", origin: "licensed", rightsStatus: "pending" }];
  job.qualityReport = { technicalReview: "passed", safetyReview: "passed" };
  assert.equal(canPreparePublicRelease(job).allowed, false);
  job.assetLedger[0].rightsStatus = "verified";
  assert.equal(canPreparePublicRelease(job).allowed, true);
});

test("requires sources and factual review for documentary and Islamic content", () => {
  const job = createProductionJob({ ...base, contentType: "documentary" });
  job.status = "ready";
  job.qualityReport = { technicalReview: "passed", safetyReview: "passed" };
  assert.equal(canPreparePublicRelease(job).allowed, false);
  job.sourceLedger = [{ title: "Source", url: "https://example.org/source", publisher: "Publisher", accessedAt: "2026-12-04", supports: ["Claim"] }];
  job.qualityReport.factualReview = "passed";
  assert.equal(canPreparePublicRelease(job).allowed, true);
});

test("rejects secret-like top-level fields", () => {
  const job = createProductionJob(base);
  job.apiKey = "must-not-be-here";
  assert.ok(validateProductionJob(job).some(error => error.includes("Secrets")));
});


test("bounds source support data before accepting a production job", () => {
  const tooMany = Array.from({ length: 101 }, (_, index) => "Claim " + index);
  const tooLong = ["x".repeat(501)];
  const job = createProductionJob(base);
  job.sourceLedger = [{
    title: "Source",
    url: "https://example.org/source",
    publisher: "Publisher",
    accessedAt: "2026-12-04",
    supports: tooMany
  }];
  assert.ok(validateProductionJob(job).some(error => error.includes("sourceLedger entry 0")));
  job.sourceLedger[0].supports = tooLong;
  assert.ok(validateProductionJob(job).some(error => error.includes("sourceLedger entry 0")));
});


test("rejects sparse source support arrays without imposing storyboard size limits on release validation", () => {
  const job = createProductionJob(base);
  job.sourceLedger = [{
    title: "Source",
    url: "https://example.org/source",
    publisher: "Publisher",
    accessedAt: "2026-12-04",
    supports: ["Supported claim."]
  }];
  assert.deepEqual(validateProductionJob(job), []);
  job.sourceLedger[0].supports = new Array(2);
  job.sourceLedger[0].supports[1] = "Supported claim.";
  assert.ok(validateProductionJob(job).some(error => error.includes("sourceLedger entry 0")));
  job.sourceLedger[0].supports = Array.from({ length: 101 }, (_, index) => "Claim " + index);
  assert.deepEqual(validateProductionJob(job), []);
});
