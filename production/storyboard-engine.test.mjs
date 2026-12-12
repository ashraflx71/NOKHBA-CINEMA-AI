import test from "node:test";
import assert from "node:assert/strict";
import { createProductionJob } from "./production-jobs.mjs";
import { createStoryboard, validateStoryboard, storyboardToMarkdown } from "./storyboard-engine.mjs";

const baseJob = () => createProductionJob({
  jobId: "job-storyboard-001",
  projectId: "cinema-demo",
  appId: "nokhba-cinema-ai",
  contentType: "cartoon",
  locale: "ar",
  brief: "قصة أصلية قصيرة عن التعاون.",
  audience: "العائلة",
  targetDurationSeconds: 60,
  aspectRatio: "16:9"
}, new Date("2026-12-04T10:00:00.000Z"));

const scenes = [
  { sceneId: "scene-01", title: "بداية الحكاية", durationSeconds: 25, visualDescription: "قرية هادئة عند شروق الشمس.", narration: "في صباح جميل بدأت الحكاية." },
  { sceneId: "scene-02", title: "التعاون", durationSeconds: 35, visualDescription: "أصدقاء يتعاونون لبناء جسر صغير.", narration: "وبالتعاون استطاعوا تجاوز الصعوبة.", onScreenText: "يد واحدة لا تصفق" }
];

test("creates sequential timecodes and an explicitly draft storyboard", () => {
  const job = baseJob();
  const storyboard = createStoryboard(job, scenes, new Date("2026-12-04T12:00:00.000Z"));
  assert.equal(storyboard.status, "draft");
  assert.equal(storyboard.scenes[0].startTimecode, "00:00:00");
  assert.equal(storyboard.scenes[0].endTimecode, "00:00:25");
  assert.equal(storyboard.scenes[1].startTimecode, "00:00:25");
  assert.equal(storyboard.scenes[1].endTimecode, "00:01:00");
  assert.equal(storyboard.reviewRequired.humanApprovalBeforeGenerationOrRelease, true);
});

test("rejects scene durations that do not equal the production target", () => {
  assert.ok(validateStoryboard(baseJob(), [scenes[0]]).some(error => error.includes("target is 60")));
});

test("requires factual claims to match a cited source support statement exactly", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [{
    title: "Reference",
    url: "https://example.org/reference",
    publisher: "Example Publisher",
    accessedAt: "2026-12-04",
    supports: ["The site opened in 1900."]
  }];
  const factualScene = {
    sceneId: "history-01",
    title: "المعلومة التاريخية",
    durationSeconds: 60,
    visualDescription: "لقطة توضيحية لمبنى تاريخي.",
    sourceRefs: [0],
    factualClaims: ["The site opened in 1900."]
  };
  assert.deepEqual(validateStoryboard(job, [factualScene]), []);
  assert.ok(validateStoryboard(job, [{ ...factualScene, factualClaims: ["A different unsupported claim."] }]).some(error => error.includes("no exact supporting source")));
});

test("rejects unknown assets and duplicate scene identifiers", () => {
  const invalid = [
    { ...scenes[0], assetIds: ["missing-asset"] },
    { ...scenes[1], sceneId: "scene-01" }
  ];
  const errors = validateStoryboard(baseJob(), invalid);
  assert.ok(errors.some(error => error.includes("assetIds")));
  assert.ok(errors.some(error => error.includes("sceneId")));
});

test("malformed source ledgers fail validation without crashing", () => {
  const job = baseJob();
  job.sourceLedger = [null];
  const candidate = { ...scenes[0], durationSeconds: 60, sourceRefs: [0], factualClaims: ["Claim"] };
  assert.ok(validateStoryboard(job, [candidate]).length > 0);
});

test("exports an Arabic Markdown review document and labels it as a plan, not a video", () => {
  const job = baseJob();
  const markdown = storyboardToMarkdown(createStoryboard(job, scenes), job);
  assert.match(markdown, /مخطط المشاهد/);
  assert.match(markdown, /ليس ملف فيديو مولّدًا/);
  assert.match(markdown, /موافقة بشرية/);
});


test("rejects sparse scene arrays instead of silently skipping missing slots", () => {
  const sparseScenes = new Array(2);
  sparseScenes[1] = { ...scenes[1], durationSeconds: 60 };
  assert.ok(validateStoryboard(baseJob(), sparseScenes).some(error => error.includes("Scene 1: must be an object")));
  assert.throws(() => createStoryboard(baseJob(), sparseScenes), TypeError);
});

test("includes factual claims in the Arabic Markdown review export", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [{
    title: "Reference",
    url: "https://example.org/reference",
    publisher: "Example Publisher",
    accessedAt: "2026-12-04",
    supports: ["The site opened in 1900."]
  }];
  const factualScene = {
    sceneId: "history-01",
    title: "المعلومة التاريخية",
    durationSeconds: 60,
    visualDescription: "لقطة توضيحية لمبنى تاريخي.",
    sourceRefs: [0],
    factualClaims: ["The site opened in 1900."]
  };
  const markdown = storyboardToMarkdown(createStoryboard(job, [factualScene]), job);
  assert.match(markdown, /الادعاءات الواقعية: The site opened in 1900\\\./);
  assert.match(markdown, /مراجع المصادر: \[0\] Reference/);
});

test("rejects source references that point to empty ledger slots", () => {
  const job = baseJob();
  job.sourceLedger = new Array(1);
  const candidate = {
    ...scenes[0],
    durationSeconds: 60,
    sourceRefs: [0],
    factualClaims: []
  };
  const errors = validateStoryboard(job, [candidate]);
  assert.ok(errors.some(error => error.includes("sourceRefs must be a dense list pointing to existing sourceLedger entries")));
  assert.throws(() => createStoryboard(job, [candidate]), TypeError);
});


test("rejects sparse scene reference lists and ambiguous duplicate asset IDs", () => {
  const job = baseJob();
  job.sourceLedger = [{
    title: "Reference", url: "https://example.org/reference", publisher: "Example Publisher",
    accessedAt: "2026-12-04", supports: []
  }];
  const sparseSourceRefs = new Array(2);
  sparseSourceRefs[1] = 0;
  const sparseSourceScene = { ...scenes[0], durationSeconds: 60, sourceRefs: sparseSourceRefs };
  assert.ok(validateStoryboard(job, [sparseSourceScene]).some(error => error.includes("dense list")));

  job.assetLedger = [
    { assetId: "asset-1", kind: "image", origin: "licensed", rightsStatus: "verified" }
  ];
  const sparseAssetIds = new Array(2);
  sparseAssetIds[1] = "asset-1";
  const sparseAssetScene = { ...scenes[0], durationSeconds: 60, assetIds: sparseAssetIds };
  assert.ok(validateStoryboard(job, [sparseAssetScene]).some(error => error.includes("dense list")));

  job.assetLedger = [
    { assetId: "asset-1", kind: "image", origin: "licensed", rightsStatus: "verified" },
    { assetId: "asset-1", kind: "image", origin: "original", rightsStatus: "pending" }
  ];
  const duplicateAssetScene = { ...scenes[0], durationSeconds: 60, assetIds: ["asset-1"] };
  assert.ok(validateStoryboard(job, [duplicateAssetScene]).some(error => error.includes("unique assetLedger records")));
});

test("resolves asset evidence safely when the ledger contains empty slots", () => {
  const job = baseJob();
  job.assetLedger = new Array(2);
  job.assetLedger[1] = {
    assetId: "asset-1", kind: "image", origin: "licensed", rightsStatus: "verified"
  };
  const scene = { ...scenes[0], durationSeconds: 60, assetIds: ["asset-1"] };
  const storyboard = createStoryboard(job, [scene]);
  assert.equal(storyboard.scenes[0].assetEvidence[0].assetId, "asset-1");
  assert.equal(storyboard.scenes[0].assetEvidence[0].rightsStatus, "verified");
});

test("escapes untrusted scene and source text in Markdown export", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [{
    title: "Source\n# forged heading",
    url: "https://example.org/a_(b)",
    publisher: "Publisher **bold**",
    accessedAt: "2026-12-04",
    supports: ["A supported fact."]
  }];
  const scene = {
    sceneId: "scene-01",
    title: "Title\n# injected heading",
    durationSeconds: 60,
    visualDescription: "Description\n- injected list <img src=x onerror=alert(1)>",
    sourceRefs: [0],
    factualClaims: ["A supported fact."]
  };
  const markdown = storyboardToMarkdown(createStoryboard(job, [scene]), job);
  assert.equal(markdown.includes("\n# injected heading"), false);
  assert.equal(markdown.includes("\n- injected list"), false);
  assert.equal(markdown.includes("\\<img"), true);
  assert.match(markdown, /Publisher \\\*\\\*bold\\\*\\\*/);
  assert.equal(markdown.includes("Source \\# forged heading"), true);
});

test("preserves validated source and asset evidence in the review handoff", () => {
  const job = baseJob();
  job.sourceLedger = [{
    title: "Original source title", url: "https://example.org/reference", publisher: "Example Publisher",
    accessedAt: "2026-12-04", supports: ["The site opened in 1900."]
  }];
  job.assetLedger = [
    { assetId: "asset-1", kind: "image", origin: "licensed", rightsStatus: "verified" }
  ];
  const scene = {
    ...scenes[0], durationSeconds: 60, sourceRefs: [0],
    factualClaims: ["The site opened in 1900."], assetIds: ["asset-1"]
  };
  const originalJob = structuredClone(job);
  const storyboard = createStoryboard(job, [scene]);
  job.sourceLedger[0].title = "Replaced source title";
  job.sourceLedger.reverse();
  job.assetLedger[0].rightsStatus = "rejected";
  assert.equal(storyboard.scenes[0].sourceEvidence[0].title, "Original source title");
  assert.equal(storyboard.scenes[0].assetEvidence[0].rightsStatus, "verified");
  const markdown = storyboardToMarkdown(storyboard, originalJob);
  assert.match(markdown, /Original source title/);
  assert.match(markdown, /حالة الحقوق: verified/);
  assert.throws(
    () => storyboardToMarkdown(storyboard, job),
    /Scene evidence no longer matches the validated production job/
  );
});


test("rejects storyboard exports when claims, source references, asset IDs or evidence become stale", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [
    {
      title: "Primary source", url: "https://example.org/primary", publisher: "Publisher A",
      accessedAt: "2026-12-11", supports: ["The site opened in 1900."]
    },
    {
      title: "Alternate source", url: "https://example.org/alternate", publisher: "Publisher B",
      accessedAt: "2026-12-11", supports: ["The site opened in 1900."]
    }
  ];
  job.assetLedger = [
    { assetId: "asset-1", kind: "image", origin: "licensed", rightsStatus: "verified" },
    { assetId: "asset-2", kind: "image", origin: "original", rightsStatus: "verified" }
  ];
  const scene = {
    ...scenes[0],
    durationSeconds: 60,
    sourceRefs: [0],
    factualClaims: ["The site opened in 1900."],
    assetIds: ["asset-1"]
  };
  const storyboard = createStoryboard(job, [scene]);

  const changedClaim = structuredClone(storyboard);
  changedClaim.scenes[0].factualClaims[0] = "An unsupported replacement claim.";
  assert.throws(
    () => storyboardToMarkdown(changedClaim, job),
    /factual claim has no exact supporting source statement/
  );

  const changedSource = structuredClone(storyboard);
  changedSource.scenes[0].sourceRefs = [1];
  assert.throws(
    () => storyboardToMarkdown(changedSource, job),
    /Scene evidence no longer matches the validated production job/
  );

  const changedAsset = structuredClone(storyboard);
  changedAsset.scenes[0].assetIds = ["asset-2"];
  assert.throws(
    () => storyboardToMarkdown(changedAsset, job),
    /Scene evidence no longer matches the validated production job/
  );

  const changedEvidence = structuredClone(storyboard);
  changedEvidence.scenes[0].sourceEvidence[0].title = "Tampered evidence";
  assert.throws(
    () => storyboardToMarkdown(changedEvidence, job),
    /Scene evidence no longer matches the validated production job/
  );
});

test("rejects sparse factual claim arrays", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [{
    title: "Reference", url: "https://example.org/reference", publisher: "Example Publisher",
    accessedAt: "2026-12-11", supports: new Array(1)
  }];
  const sparseClaims = new Array(1);
  assert.ok(validateStoryboard(job, [{
    ...scenes[0], durationSeconds: 60, sourceRefs: [0], factualClaims: sparseClaims
  }]).some(error => error.includes("factualClaims must contain")));
});

test("snapshots source URLs as immutable text", () => {
  const job = baseJob();
  job.sourceLedger = [{
    title: "Reference", url: new URL("https://example.org/original"), publisher: "Example Publisher",
    accessedAt: "2026-12-11", supports: []
  }];
  const storyboard = createStoryboard(job, [{
    ...scenes[0], durationSeconds: 60, sourceRefs: [0], factualClaims: []
  }]);
  job.sourceLedger[0].url.pathname = "/changed";
  assert.equal(storyboard.scenes[0].sourceEvidence[0].url, "https://example.org/original");
});

test("escapes ampersands so literal HTML entity notation is preserved", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [{
    title: "Reference", url: "https://example.org/reference", publisher: "Example Publisher",
    accessedAt: "2026-12-11", supports: ["The HTML entity &copy; denotes copyright."]
  }];
  const markdown = storyboardToMarkdown(createStoryboard(job, [{
    ...scenes[0], durationSeconds: 60, sourceRefs: [0],
    factualClaims: ["The HTML entity &copy; denotes copyright."]
  }]), job);
  assert.ok(markdown.includes("\\&copy;"));
});


test("normalizes source URLs with embedded line breaks before snapshot and export", () => {
  const job = baseJob();
  job.sourceLedger = [{
    title: "Reference", url: "https://example.org/a\r\nb", publisher: "Example Publisher",
    accessedAt: "2026-12-11", supports: []
  }];
  const expectedUrl = new URL(job.sourceLedger[0].url).href;
  const storyboard = createStoryboard(job, [{
    ...scenes[0], durationSeconds: 60, sourceRefs: [0], factualClaims: []
  }]);
  assert.equal(storyboard.scenes[0].sourceEvidence[0].url, expectedUrl);
  assert.ok(storyboardToMarkdown(storyboard, job).includes(expectedUrl.replaceAll(".", "\\.")));
});

test("recomputes exported timecodes from edited scene durations", () => {
  const job = baseJob();
  const storyboard = createStoryboard(job, scenes);
  storyboard.scenes[0].durationSeconds = 20;
  storyboard.scenes[1].durationSeconds = 40;
  const markdown = storyboardToMarkdown(storyboard, job);
  assert.match(markdown, /التوقيت: 00:00:00 → 00:00:20/);
  assert.match(markdown, /التوقيت: 00:00:20 → 00:01:00/);
});

test("rejects exported timelines whose scene durations no longer match the target", () => {
  const job = baseJob();
  const storyboard = createStoryboard(job, scenes);
  storyboard.scenes[0].durationSeconds = 20;
  assert.throws(() => storyboardToMarkdown(storyboard, job), /Scene durations total 55 seconds; job target is 60 seconds/);
});

test("rejects tampered prototype-named asset evidence keys", () => {
  const job = baseJob();
  const asset = {
    assetId: "asset-prototype",
    kind: "image",
    origin: "licensed",
    rightsStatus: "verified"
  };
  Object.defineProperty(asset, "__proto__", {
    value: "trusted-evidence",
    enumerable: true
  });
  job.assetLedger = [asset];
  const scene = {
    ...scenes[0],
    durationSeconds: 60,
    sourceRefs: [],
    factualClaims: [],
    assetIds: ["asset-prototype"]
  };
  const storyboard = createStoryboard(job, [scene]);
  Object.defineProperty(storyboard.scenes[0].assetEvidence[0], "__proto__", {
    value: "tampered-evidence",
    enumerable: true,
    configurable: true
  });
  assert.throws(
    () => storyboardToMarkdown(storyboard, job),
    /Scene evidence no longer matches/
  );
});

test("exports valid asset evidence when ledger object keys are reordered", () => {
  const job = baseJob();
  job.assetLedger = [{
    assetId: "asset-order",
    kind: "image",
    origin: "licensed",
    rightsStatus: "verified"
  }];
  const scene = {
    ...scenes[0],
    durationSeconds: 60,
    sourceRefs: [],
    factualClaims: [],
    assetIds: ["asset-order"]
  };
  const storyboard = createStoryboard(job, [scene]);
  job.assetLedger[0] = {
    rightsStatus: "verified",
    origin: "licensed",
    kind: "image",
    assetId: "asset-order"
  };
  const markdown = storyboardToMarkdown(storyboard, job);
  assert.ok(markdown.includes("asset" + "\\" + "-order"));
  assert.match(markdown, /حالة الحقوق: verified/);
});
