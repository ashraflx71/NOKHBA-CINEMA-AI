import test from "node:test";
import assert from "node:assert/strict";
import { createProductionJob, validateProductionJob, canPreparePublicRelease } from "./production-jobs.mjs";

function attachFinalReleaseEvidence(job, { external = false } = {}) {
  job.assetLedger = [{
    assetId: "final-video-1",
    kind: "video",
    origin: external ? "licensed" : "original",
    rightsStatus: "verified",
    ...(external ? { license: "CC-BY-4.0", sourceUrl: "https://example.org/final-video-1" } : {})
  }];
  job.finalOutput = {
    assetId: "final-video-1",
    sha256: "a".repeat(64),
    mimeType: "video/mp4",
    durationSeconds: job.targetDurationSeconds,
    verifiedAt: "2026-12-04T12:00:00.000Z"
  };
  job.humanApproval = {
    reviewerId: "owner-1",
    decision: "approved",
    approvedAt: "2026-12-04T12:05:00.000Z"
  };
}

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

test("rejects malformed ledgers instead of silently dropping supplied data", () => {
  for (const [field, value] of [
    ["sourceLedger", { title: "untrusted source" }],
    ["assetLedger", { assetId: "unverified-asset", rightsStatus: "verified" }],
    ["providerPlan", { provider: "unexpected-provider", enabled: true }]
  ]) {
    assert.throws(
      () => createProductionJob({ ...base, [field]: value }),
      new RegExp("Invalid " + field)
    );
  }
});

test("rejects unsupported apps and malformed durations", () => {
  const job = createProductionJob(base);
  job.appId = "unknown-app";
  job.targetDurationSeconds = 0;
  assert.ok(validateProductionJob(job).some(error => error.includes("appId")));
  assert.ok(validateProductionJob(job).some(error => error.includes("targetDurationSeconds")));
});

test("rejects job IDs shorter than the schema minimum", () => {
  assert.throws(() => createProductionJob({ ...base, jobId: "job-1" }), /Invalid jobId/);
});

test("requires timezone-qualified, calendar-valid ISO timestamps", () => {
  const invalidValues = [
    "2026-12-04T12:00:00",
    "2026-02-30T12:00:00Z",
    "2026-12-04T25:00:00Z",
    "2026-12-04T12:60:00Z",
    "2026-12-04T12:00:60Z",
    "2026-12-04T12:00:00+24:00"
  ];
  for (const value of invalidValues) {
    const job = createProductionJob(base);
    job.createdAt = value;
    assert.ok(validateProductionJob(job).some(error => error.includes("timestamps")), value);
  }
  const valid = createProductionJob(base);
  valid.createdAt = "2024-02-29T23:59:59.123+02:00";
  assert.equal(validateProductionJob(valid).length, 0);
});

test("rejects impossible calendar dates in source records", () => {
  const job = createProductionJob(base);
  job.sourceLedger = [{
    title: "Reference",
    url: "https://example.org/source",
    publisher: "Publisher",
    accessedAt: "2026-02-31",
    supports: []
  }];
  assert.ok(validateProductionJob(job).some(error => error.includes("sourceLedger entry 0")));
});

test("prevents enabling a provider before free-tier verification", () => {
  const job = createProductionJob(base);
  job.providerPlan = [{ capability: "video", provider: "example", model: "demo", freeTierVerified: false, enabled: true }];
  assert.ok(validateProductionJob(job).some(error => error.includes("free-tier verification")));
});

test("rejects credential-like keys nested in retained assets and provider data", () => {
  const job = createProductionJob(base);
  job.assetLedger = [{
    assetId: "asset-1", kind: "image", origin: "licensed", rightsStatus: "verified",
    metadata: { apiKey: "not-a-real-key" }
  }];
  assert.ok(validateProductionJob(job).some(error => error.includes("Secrets")));
});

test("rejects undeclared ledger and provider properties", () => {
  const job = createProductionJob(base);
  job.assetLedger = [{ assetId: "asset-1", kind: "image", origin: "licensed", rightsStatus: "verified", internalNote: "unexpected" }];
  assert.ok(validateProductionJob(job).some(error => error.includes("assetLedger entry")));
  job.assetLedger = [];
  job.providerPlan = [{ capability: "text", provider: "example", model: "demo", freeTierVerified: true, enabled: false, endpointOverride: "https://example.org" }];
  assert.ok(validateProductionJob(job).some(error => error.includes("providerPlan entry")));
});

test("validates optional asset metadata types and URLs", () => {
  const job = createProductionJob(base);
  job.assetLedger = [{ assetId: "asset-1", kind: "image", origin: "licensed", rightsStatus: "verified", license: { text: "v1" } }];
  assert.ok(validateProductionJob(job).some(error => error.includes("license")));
  job.assetLedger[0] = { assetId: "asset-1", kind: "image", origin: "licensed", rightsStatus: "verified", sourceUrl: "javascript:alert(1)" };
  assert.ok(validateProductionJob(job).some(error => error.includes("sourceUrl")));
});

test("blocks public release until rights and quality checks pass and external provenance exists", () => {
  const job = createProductionJob(base);
  job.status = "ready";
  job.assetLedger = [{ assetId: "clip-1", kind: "video", origin: "licensed", rightsStatus: "pending" }];
  job.qualityReport = { technicalReview: "passed", safetyReview: "passed" };
  assert.equal(canPreparePublicRelease(job).allowed, false);
  job.assetLedger[0].rightsStatus = "verified";
  assert.equal(canPreparePublicRelease(job).allowed, false);
  job.assetLedger[0].license = "CC-BY-4.0";
  job.assetLedger[0].sourceUrl = "https://example.org/clip-1";
  job.finalOutput = { assetId: "clip-1", sha256: "b".repeat(64), mimeType: "video/mp4", durationSeconds: 60, verifiedAt: "2026-12-04T12:00:00.000Z" };
  assert.equal(canPreparePublicRelease(job).allowed, false);
  job.humanApproval = { reviewerId: "owner-1", decision: "approved", approvedAt: "2026-12-04T12:05:00.000Z" };
  assert.equal(canPreparePublicRelease(job).allowed, true);
});

test("original assets do not require external license and source metadata", () => {
  const job = createProductionJob(base);
  job.status = "ready";
  attachFinalReleaseEvidence(job);
  job.qualityReport = { technicalReview: "passed", safetyReview: "passed" };
  assert.equal(canPreparePublicRelease(job).allowed, true);
});

test("requires sources and factual review for documentary and Islamic content", () => {
  const job = createProductionJob({ ...base, contentType: "documentary" });
  job.status = "ready";
  job.qualityReport = { technicalReview: "passed", safetyReview: "passed" };
  assert.equal(canPreparePublicRelease(job).allowed, false);
  job.sourceLedger = [{ title: "Source", url: "https://example.org/source", publisher: "Publisher", accessedAt: "2026-12-04", supports: ["Claim"] }];
  job.qualityReport.factualReview = "passed";
  attachFinalReleaseEvidence(job);
  assert.equal(canPreparePublicRelease(job).allowed, true);
});

test("blocks release until a verified final video and explicit human approval exist", () => {
  const job = createProductionJob(base);
  job.status = "ready";
  job.assetLedger = [{ assetId: "final-video-1", kind: "video", origin: "original", rightsStatus: "verified" }];
  job.qualityReport = { technicalReview: "passed", safetyReview: "passed" };
  assert.equal(canPreparePublicRelease(job).allowed, false);
  job.finalOutput = { assetId: "final-video-1", sha256: "c".repeat(64), mimeType: "video/mp4", durationSeconds: 60, verifiedAt: "2026-12-04T12:00:00.000Z" };
  assert.equal(canPreparePublicRelease(job).allowed, false);
  job.humanApproval = { reviewerId: "owner-1", decision: "approved", approvedAt: "2026-12-04T12:05:00.000Z" };
  assert.equal(canPreparePublicRelease(job).allowed, true);
});

test("rejects malformed final media evidence and approval records", () => {
  const job = createProductionJob(base);
  job.assetLedger = [{ assetId: "final-video-1", kind: "image", origin: "original", rightsStatus: "verified" }];
  job.finalOutput = { assetId: "final-video-1", sha256: "not-a-hash", mimeType: "video/mp4", durationSeconds: 60, verifiedAt: "2026-12-04T12:00:00.000Z" };
  assert.ok(validateProductionJob(job).some(error => error.includes("finalOutput")));
  job.finalOutput = { assetId: "missing-video", sha256: "d".repeat(64), mimeType: "video/mp4", durationSeconds: 60, verifiedAt: "2026-12-04T12:00:00.000Z" };
  assert.ok(validateProductionJob(job).some(error => error.includes("exactly one video asset")));
  job.finalOutput = null;
  job.humanApproval = { reviewerId: "owner-1", decision: "rejected", approvedAt: "2026-12-04T12:05:00.000Z" };
  assert.ok(validateProductionJob(job).some(error => error.includes("humanApproval")));
});

test("rejects secret-like top-level fields", () => {
  const job = createProductionJob(base);
  job.apiKey = "must-not-be-here";
  assert.ok(validateProductionJob(job).some(error => error.includes("Secrets")));
});

test("rejects sparse source, asset, provider and source-support arrays", () => {
  const sparseSourceLedger = new Array(1);
  const sparseAssetLedger = new Array(1);
  const sparseProviderPlan = new Array(1);
  const sparseSupports = new Array(1);
  const source = {
    title: "Reference",
    url: "https://example.org/source",
    publisher: "Publisher",
    accessedAt: "2026-12-04",
    supports: []
  };

  for (const [field, value] of [
    ["sourceLedger", sparseSourceLedger],
    ["assetLedger", sparseAssetLedger],
    ["providerPlan", sparseProviderPlan]
  ]) {
    assert.throws(
      () => createProductionJob({ ...base, [field]: value }),
      new RegExp("Invalid " + field)
    );
  }

  const job = createProductionJob(base);
  job.sourceLedger = [{ ...source, supports: sparseSupports }];
  assert.ok(validateProductionJob(job).some(error => error.includes("sourceLedger entry 0")));
  assert.equal(canPreparePublicRelease({
    ...job,
    status: "ready",
    sourceLedger: sparseSourceLedger,
    qualityReport: { technicalReview: "passed", safetyReview: "passed" }
  }).allowed, false);
});
