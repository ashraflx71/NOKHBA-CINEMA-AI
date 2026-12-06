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

const sourceEntry = supports => ({
  title: "Reference",
  url: "https://example.org/reference",
  publisher: "Example Publisher",
  accessedAt: "2026-12-04",
  supports
});
const makeFactualScene = (claim, overrides = {}) => ({
  sceneId: "history-01",
  title: "المعلومة التاريخية",
  durationSeconds: 60,
  visualDescription: "لقطة توضيحية لمبنى تاريخي.",
  sourceRefs: [0],
  factualClaims: [claim],
  ...overrides
});

test("creates sequential timecodes and an explicitly draft storyboard", () => {
  const storyboard = createStoryboard(baseJob(), scenes, new Date("2026-12-04T12:00:00.000Z"));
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
  job.sourceLedger = [sourceEntry(["The site opened in 1900."])];
  const factualScene = makeFactualScene("The site opened in 1900.");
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
  const markdown = storyboardToMarkdown(createStoryboard(baseJob(), scenes));
  assert.match(markdown, /مخطط المشاهد/);
  assert.match(markdown, /ليس ملف فيديو مولّدًا/);
  assert.match(markdown, /موافقة بشرية/);
});


test("rejects sparse scene arrays instead of silently skipping missing scenes", () => {
  const sparseScenes = new Array(2);
  sparseScenes[1] = { ...scenes[0], durationSeconds: 60 };
  assert.ok(validateStoryboard(baseJob(), sparseScenes).some(error => error.includes("Scene 1: must be an object.")));
});

test("includes factual claims and their zero-based source references in Markdown export", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [sourceEntry(["The site opened in 1900."])];
  const factualScene = makeFactualScene("The site opened in 1900.");
  const markdown = storyboardToMarkdown(createStoryboard(job, [factualScene]));
  assert.match(markdown, /نص الادعاء: The site opened in 1900\.\n    - مراجع المطابقة: 0/);
});


test("starts each factual claim on its own Markdown list line", () => {
  const job = baseJob();
  job.contentType = "documentary";
  const claims = ["The site opened in 1900.", "The archive was founded in 1920."];
  job.sourceLedger = [sourceEntry(claims)];
  const factualScene = makeFactualScene(claims[0], {
    title: "المعلومة",
    visualDescription: "لقطة توضيحية.",
    factualClaims: claims
  });
  const markdown = storyboardToMarkdown(createStoryboard(job, [factualScene]));
  assert.ok(markdown.includes(
    "- الادعاءات الواقعية ومراجعها: \n  - نص الادعاء: The site opened in 1900.\n    - مراجع المطابقة: 0\n  - نص الادعاء: The archive was founded in 1920.\n    - مراجع المطابقة: 0"
  ));
});

test("does not attribute factual claims to malformed or partial source support text", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [sourceEntry(["The site opened in 1900."])];
  const factualScene = makeFactualScene("The site opened in 1900.");
  const storyboard = createStoryboard(job, [factualScene]);
  storyboard.sourceLedger[0].supports = "The site opened in 1900. Another unsupported claim.";
  const markdown = storyboardToMarkdown(storyboard);
  assert.match(markdown, /نص الادعاء: The site opened in 1900\.\n    - مراجع المطابقة: غير محدد/);
});


test("renders factual claims as literal single-line Markdown text", () => {
  const job = baseJob();
  job.contentType = "documentary";
  const claim = "A safe claim.\n## forged heading <script>alert(1)</script> **bold**";
  job.sourceLedger = [sourceEntry([claim])];
  const factualScene = makeFactualScene(claim, { title: "المعلومة", visualDescription: "لقطة توضيحية." });
  const markdown = storyboardToMarkdown(createStoryboard(job, [factualScene]));
  assert.ok(markdown.includes("A safe claim. \\#\\# forged heading &lt;script&gt;alert\\(1\\)&lt;/script&gt; \\*\\*bold\\*\\*"));
  assert.doesNotMatch(markdown, /\n## forged heading/);
  assert.doesNotMatch(markdown, /\*\*bold\*\*/);
});


test("bounds per-scene source references and factual claims", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = Array.from({ length: 101 }, (_, index) => ({
    title: "Reference " + index,
    url: "https://example.org/" + index,
    publisher: "Example Publisher",
    accessedAt: "2026-12-04",
    supports: ["Claim"]
  }));
  const tooManyRefs = {
    sceneId: "history-01",
    title: "المعلومة",
    durationSeconds: 60,
    visualDescription: "لقطة توضيحية.",
    sourceRefs: Array.from({ length: 101 }, (_, index) => index)
  };
  assert.ok(validateStoryboard(job, [tooManyRefs]).some(error => error.includes("sourceRefs")));
  job.sourceLedger = [job.sourceLedger[0]];
  const tooManyClaims = {
    ...tooManyRefs,
    sourceRefs: [0],
    factualClaims: Array.from({ length: 51 }, () => "Claim")
  };
  assert.ok(validateStoryboard(job, [tooManyClaims]).some(error => error.includes("factualClaims")));
});

test("escapes every editable scene field in Markdown export", () => {
  const scene = {
    ...scenes[0],
    title: "Title\n## forged heading **bold**",
    visualDescription: "Visual <script>alert(1)</script>",
    narration: "Narration\n- forged list item",
    dialogue: "**forged bold**",
    onScreenText: "[forged](https://example.org)"
  };
  const markdown = storyboardToMarkdown(createStoryboard(baseJob(), [
    scene,
    scenes[1]
  ]));
  assert.ok(markdown.includes("Title \\#\\# forged heading \\*\\*bold\\*\\*"));
  assert.ok(markdown.includes("Visual &lt;script&gt;alert\\(1\\)&lt;/script&gt;"));
  assert.ok(markdown.includes("Narration \\- forged list item"));
  assert.ok(markdown.includes("\\*\\*forged bold\\*\\*"));
  assert.ok(markdown.includes("\\[forged\\]\\(https://example.org\\)"));
  assert.doesNotMatch(markdown, /\n## forged heading/);
  assert.doesNotMatch(markdown, /\n- forged list item/);
});

test("deduplicates source references in exported claim attribution", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [sourceEntry(["The site opened in 1900."])];
  const factualScene = {
    sceneId: "history-01",
    title: "المعلومة",
    durationSeconds: 60,
    visualDescription: "لقطة توضيحية.",
    sourceRefs: [0],
    factualClaims: ["The site opened in 1900."]
  };
  const storyboard = createStoryboard(job, [factualScene]);
  storyboard.scenes[0].sourceRefs = [0, 0, 0];
  const markdown = storyboardToMarkdown(storyboard);
  assert.ok(markdown.includes("نص الادعاء: The site opened in 1900.\n    - مراجع المطابقة: 0"));
  assert.equal((markdown.match(/^    - مراجع المطابقة: 0$/gm) || []).length, 1);
  assert.doesNotMatch(markdown, /المصادر: 0, 0/);
});


test("refuses oversized mutable attribution arrays during export", () => {
  const storyboard = createStoryboard(baseJob(), scenes);
  storyboard.scenes[0].sourceRefs = Array.from({ length: 101 }, (_, index) => index);
  assert.throws(() => storyboardToMarkdown(storyboard), /source references exceed the export limit/);
  storyboard.scenes[0].sourceRefs = [];
  storyboard.scenes[0].factualClaims = Array.from({ length: 51 }, () => "Claim");
  assert.throws(() => storyboardToMarkdown(storyboard), /factual claims exceed the export limit/);
});

test("skips source identity serialization when edited support data is invalid", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [sourceEntry(["Supported claim."])];
  const storyboard = createStoryboard(job, [makeFactualScene("Supported claim.")]);
  const invalidSupports = ["x".repeat(501)];
  invalidSupports.toJSON = () => { throw new Error("invalid support data must not be serialized"); };
  storyboard.sourceLedger[0].supports = invalidSupports;
  const markdown = storyboardToMarkdown(storyboard);
  assert.ok(markdown.includes("- مراجع المصادر: 0"));
  assert.ok(markdown.includes("- تنبيه المصادر: تعذر التحقق من المراجع 0"));
  assert.ok(markdown.includes("- مراجع المطابقة: غير محدد"));
});

test("normalizes valid support arrays before identity snapshots and export", () => {
  const job = baseJob();
  job.contentType = "documentary";
  const supportText = "Supported claim.";
  const throwingSupports = [supportText];
  throwingSupports.toJSON = () => { throw new Error("custom serializer must not run"); };
  job.sourceLedger = [sourceEntry(throwingSupports)];
  const storyboard = createStoryboard(job, [makeFactualScene(supportText)]);
  assert.deepEqual(storyboard.sourceLedger[0].supports, [supportText]);
  assert.match(storyboard.sourceLedgerSnapshot[0], /Supported claim/);
  assert.match(storyboardToMarkdown(storyboard), /مراجع المطابقة: 0/);

  const changingSupports = [supportText];
  changingSupports.toJSON = () => ["Forged claim."];
  job.sourceLedger = [sourceEntry(changingSupports)];
  const stableStoryboard = createStoryboard(job, [makeFactualScene(supportText)]);
  assert.deepEqual(stableStoryboard.sourceLedger[0].supports, [supportText]);
  assert.match(storyboardToMarkdown(stableStoryboard), /مراجع المطابقة: 0/);
});

test("does not attribute claims when edited source support arrays exceed bounds", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [sourceEntry(["Supported claim."])];
  const factualScene = makeFactualScene("Supported claim.", { title: "المعلومة", visualDescription: "لقطة توضيحية." });
  const storyboard = createStoryboard(job, [factualScene]);
  storyboard.sourceLedger[0].supports = Array.from({ length: 101 }, () => "Supported claim.");
  const markdown = storyboardToMarkdown(storyboard);
  assert.ok(markdown.includes("نص الادعاء: Supported claim.\n    - مراجع المطابقة: غير محدد"));
});


test("keeps claim-authored citation-like text separate from generated source references", () => {
  const job = baseJob();
  job.contentType = "documentary";
  const claim = "The archive opened in 1900. (المصادر: 99)";
  job.sourceLedger = [sourceEntry([claim])];
  const factualScene = makeFactualScene(claim, { title: "المعلومة", visualDescription: "لقطة توضيحية." });
  const markdown = storyboardToMarkdown(createStoryboard(job, [factualScene]));
  assert.ok(markdown.includes("نص الادعاء: The archive opened in 1900. \\(المصادر: 99\\)\n    - مراجع المطابقة: 0"));
});

test("rejects sparse support arrays and applies support bounds only to storyboard creation", () => {
  const job = baseJob();
  job.sourceLedger = [sourceEntry(new Array(2))];
  job.sourceLedger[0].supports[1] = "Supported claim.";
  const factualScene = makeFactualScene("Supported claim.", { title: "المعلومة", visualDescription: "لقطة توضيحية." });
  assert.ok(validateStoryboard(job, [factualScene]).some(error => error.includes("storyboard limits")));
  assert.throws(() => createStoryboard(job, [factualScene]), /storyboard limits/);
});

test("snapshots support statements only for sources cited by storyboard scenes", () => {
  const job = baseJob();
  job.sourceLedger = [
    { title: "Used", url: "https://example.org/used", publisher: "Publisher", accessedAt: "2026-12-04", supports: ["Used claim."] },
    { title: "Unused", url: "https://example.org/unused", publisher: "Publisher", accessedAt: "2026-12-04", supports: Array.from({ length: 101 }, (_, index) => "Unused claim " + index) }
  ];
  const scene = { ...scenes[0], sourceRefs: [0] };
  const storyboard = createStoryboard(job, [scene, scenes[1]]);
  assert.deepEqual(storyboard.sourceLedger[0].supports, ["Used claim."]);
  assert.equal(storyboard.sourceLedger[1], null);
});


test("enforces source support count and text limits when creating storyboards", () => {
  const job = baseJob();
  job.sourceLedger = [sourceEntry(Array.from({ length: 101 }, (_, index) => "Claim " + index))];
  const scene = { ...scenes[0], sourceRefs: [0] };
  assert.ok(validateStoryboard(job, [scene]).some(error => error.includes("storyboard limits")));
  job.sourceLedger[0].supports = ["x".repeat(501)];
  assert.ok(validateStoryboard(job, [scene]).some(error => error.includes("storyboard limits")));
});


test("preserves legacy source reference indexes without claiming unverifiable attribution", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [sourceEntry(["Supported claim."])];
  const storyboard = createStoryboard(job, [makeFactualScene("Supported claim.")]);
  delete storyboard.sourceLedger;
  delete storyboard.sourceLedgerSnapshot;
  const markdown = storyboardToMarkdown(storyboard);
  assert.ok(markdown.includes("- مراجع المصادر: 0"));
  assert.ok(markdown.includes("مسودة قديمة أو غير مكتملة"));
  assert.ok(markdown.includes("- مراجع المطابقة: غير محدد"));
});

test("rejects attribution when an edited draft changes the source at a referenced index", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [
    sourceEntry(["Supported claim."]),
    { ...sourceEntry(["Different claim."]), title: "Second source", url: "https://example.org/second" }
  ];
  const storyboard = createStoryboard(job, [makeFactualScene("Supported claim.")]);
  storyboard.sourceLedger.reverse();
  const markdown = storyboardToMarkdown(storyboard);
  assert.ok(markdown.includes("- مراجع المصادر: 0"));
  assert.ok(markdown.includes("- تنبيه المصادر: تعذر التحقق من المراجع 0"));
  assert.ok(markdown.includes("- مراجع المطابقة: غير محدد"));
});

test("preserves indexes for partially unverifiable citations while withholding their attribution", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [
    sourceEntry(["Supported claim."]),
    { ...sourceEntry(["A different claim."]), title: "Second source", url: "https://example.org/second" }
  ];
  const factualScene = makeFactualScene("Supported claim.");
  factualScene.sourceRefs = [0, 1];
  const storyboard = createStoryboard(job, [factualScene]);
  storyboard.sourceLedger[1].publisher = "Edited publisher";
  const markdown = storyboardToMarkdown(storyboard);
  assert.ok(markdown.includes("- مراجع المصادر: 0, 1"));
  assert.ok(markdown.includes("- تنبيه المصادر: تعذر التحقق من المراجع 1"));
  assert.ok(markdown.includes("- مراجع المطابقة: 0"));
  assert.doesNotMatch(markdown, /مراجع المطابقة: 0, 1/);
});

test("rejects oversized cited source metadata before creating an identity snapshot", () => {
  const job = baseJob();
  job.sourceLedger = [sourceEntry(["Supported claim."])];
  job.sourceLedger[0].title = "x".repeat(501);
  const factualScene = { ...scenes[0], sourceRefs: [0] };
  assert.ok(validateStoryboard(job, [factualScene]).some(error => error.includes("cited source metadata exceeds storyboard limits")));
});

test("copies only the allowed metadata for cited source snapshots", () => {
  const job = baseJob();
  job.sourceLedger = [Object.assign(sourceEntry(["Claim."]), { privateNote: "must not be copied" })];
  const storyboard = createStoryboard(job, [{ ...scenes[0], sourceRefs: [0] }, scenes[1]]);
  assert.equal(storyboard.sourceLedger[0].privateNote, undefined);
  assert.equal(storyboard.sourceLedgerSnapshot.length, 1);
});


test("copies validated support values by index instead of trusting custom iterators", () => {
  const job = baseJob();
  job.contentType = "documentary";
  const supportText = "Supported claim.";
  const customIteratorSupports = [supportText];
  customIteratorSupports[Symbol.iterator] = function* () {
    yield "Forged claim.";
  };
  job.sourceLedger = [sourceEntry(customIteratorSupports)];
  const storyboard = createStoryboard(job, [makeFactualScene(supportText)]);
  assert.deepEqual(storyboard.sourceLedger[0].supports, [supportText]);
  const markdown = storyboardToMarkdown(storyboard);
  assert.match(markdown, /مراجع المطابقة: 0/);
  assert.doesNotMatch(markdown, /Forged claim/);
});


test("withholds export attribution when edited support indexes differ from serialized values", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [sourceEntry(["Supported claim."])];
  const storyboard = createStoryboard(job, [makeFactualScene("Supported claim.")]);
  const forgedSupports = ["Forged claim."];
  forgedSupports.toJSON = () => ["Supported claim."];
  storyboard.sourceLedger[0].supports = forgedSupports;
  storyboard.scenes[0].factualClaims = ["Forged claim."];
  const markdown = storyboardToMarkdown(storyboard);
  assert.ok(markdown.includes("- مراجع المصادر: 0"));
  assert.ok(markdown.includes("- تنبيه المصادر: تعذر التحقق من المراجع 0"));
  assert.ok(markdown.includes("نص الادعاء: Forged claim.\n    - مراجع المطابقة: غير محدد"));
});




test("bounds the source ledger snapshot before support getters can append entries", () => {
  const job = baseJob();
  let reads = 0;
  const supports = ["Supported claim."];
  Object.defineProperty(supports, 0, {
    configurable: true,
    enumerable: true,
    get() {
      reads += 1;
      job.sourceLedger.push(sourceEntry(["Appended claim."]));
      return "Supported claim.";
    }
  });
  job.sourceLedger = [sourceEntry(supports)];
  const storyboard = createStoryboard(job, [makeFactualScene("Supported claim.")]);
  assert.equal(reads, 1);
  assert.equal(storyboard.sourceLedger.length, 1);
  assert.deepEqual(storyboard.sourceLedger[0].supports, ["Supported claim."]);
});

test("does not read support values belonging only to uncited sources", () => {
  const job = baseJob();
  const uncitedSupports = ["Unused claim."];
  Object.defineProperty(uncitedSupports, 0, {
    configurable: true,
    enumerable: true,
    get() {
      throw new Error("uncited support values must not be evaluated");
    }
  });
  job.sourceLedger = [
    sourceEntry(uncitedSupports),
    sourceEntry(["Supported claim."])
  ];
  const scene = makeFactualScene("Supported claim.");
  scene.sourceRefs = [1];
  const storyboard = createStoryboard(job, [scene]);
  assert.equal(storyboard.sourceLedger[0], null);
  assert.deepEqual(storyboard.sourceLedger[1].supports, ["Supported claim."]);
});

test("validates and records the same one-time indexed source snapshot", () => {
  const job = baseJob();
  job.contentType = "documentary";
  let reads = 0;
  const supports = ["Supported claim."];
  Object.defineProperty(supports, 0, {
    configurable: true,
    enumerable: true,
    get() {
      reads += 1;
      return reads === 1 ? "Supported claim." : "Forged claim.";
    }
  });
  job.sourceLedger = [sourceEntry(supports)];
  const storyboard = createStoryboard(job, [makeFactualScene("Supported claim.")]);
  assert.equal(reads, 1);
  assert.deepEqual(storyboard.sourceLedger[0].supports, ["Supported claim."]);
  assert.match(storyboardToMarkdown(storyboard), /مراجع المطابقة: 0/);
});


test("keeps scene citation indexes stable when support getters mutate the input scenes", () => {
  const job = baseJob();
  const firstSupports = ["Supported claim."];
  Object.defineProperty(firstSupports, 0, {
    configurable: true,
    enumerable: true,
    get() {
      scene.sourceRefs[0] = 1;
      return "Supported claim.";
    }
  });
  const unusedSupports = ["Unused claim."];
  Object.defineProperty(unusedSupports, 0, {
    configurable: true,
    enumerable: true,
    get() {
      throw new Error("newly introduced citation must not be consumed");
    }
  });
  job.sourceLedger = [sourceEntry(firstSupports), sourceEntry(unusedSupports)];
  const scene = makeFactualScene("Supported claim.");
  const storyboard = createStoryboard(job, [scene]);
  assert.deepEqual(scene.sourceRefs, [1]);
  assert.deepEqual(storyboard.scenes[0].sourceRefs, [0]);
  assert.deepEqual(storyboard.sourceLedger[0].supports, ["Supported claim."]);
  assert.equal(storyboard.sourceLedger[1], null);
});

test("does not normalize inherited values from sparse cited support arrays", () => {
  const job = baseJob();
  const inherited = Object.create({ 0: "Supported claim." });
  const sparseSupports = [];
  Object.setPrototypeOf(sparseSupports, inherited);
  sparseSupports.length = 1;
  job.sourceLedger = [sourceEntry(sparseSupports)];
  const scene = makeFactualScene("Supported claim.");
  assert.ok(validateStoryboard(job, [scene]).some(error => error.includes("storyboard limits")));
  assert.throws(() => createStoryboard(job, [scene]), /storyboard limits/);
});


test("preserves uncited holes in the source ledger snapshot", () => {
  const job = baseJob();
  job.sourceLedger = new Array(2);
  job.sourceLedger[1] = sourceEntry(["Supported claim."]);
  const scene = makeFactualScene("Supported claim.");
  scene.sourceRefs = [1];
  const storyboard = createStoryboard(job, [scene]);
  assert.equal(storyboard.sourceLedger.length, 2);
  assert.equal(Object.prototype.hasOwnProperty.call(storyboard.sourceLedger, 0), false);
  assert.deepEqual(storyboard.sourceLedger[1].supports, ["Supported claim."]);
});

test("does not evaluate unrelated enumerable job extension getters", () => {
  const job = baseJob();
  Object.defineProperty(job, "extensionMetadata", {
    enumerable: true,
    configurable: true,
    get() {
      throw new Error("unrelated extension getter must not run");
    }
  });
  const storyboard = createStoryboard(job, scenes);
  assert.equal(storyboard.status, "draft");
});

test("rejects forged bounded support values even when a custom serializer mimics the original", () => {
  const job = baseJob();
  job.contentType = "documentary";
  job.sourceLedger = [sourceEntry(["Supported claim."])];
  const storyboard = createStoryboard(job, [makeFactualScene("Supported claim.")]);

  const editedSupports = ["Forged claim."];
  editedSupports.toJSON = () => ["Supported claim."];
  storyboard.sourceLedger[0].supports = editedSupports;

  const markdown = storyboardToMarkdown(storyboard);
  assert.ok(markdown.includes("- مراجع المصادر: 0"));
  assert.ok(markdown.includes("- تنبيه المصادر: تعذر التحقق من المراجع 0"));
  assert.ok(markdown.includes("- مراجع المطابقة: غير محدد"));
});
