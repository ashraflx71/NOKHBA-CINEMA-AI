import { validateProductionJob } from "./production-jobs.mjs";

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const MAX_SCENES = 120;
const isDenseArray = value => Array.isArray(value) && Array.from({ length: value.length }, (_, index) => Object.prototype.hasOwnProperty.call(value, index)).every(Boolean);

/**
 * Validate a time-coded storyboard against its production job.
 * Factual claims must exactly match a support statement in a cited source.
 * Asset references must resolve to the job's provenance ledger.
 */
export function validateStoryboard(job, scenes) {
  const errors = [];
  const jobErrors = validateProductionJob(job);
  if (jobErrors.length) errors.push(...jobErrors.map(error => "Job: " + error));
  if (!Array.isArray(scenes) || scenes.length < 1 || scenes.length > MAX_SCENES) {
    errors.push("Storyboard must contain between 1 and " + MAX_SCENES + " scenes.");
    return errors;
  }

  const seen = new Set();
  const sourceLedger = Array.isArray(job?.sourceLedger) ? job.sourceLedger : [];
  const assetLedger = Array.isArray(job?.assetLedger) ? job.assetLedger : [];
  const assetCounts = new Map();
  for (const asset of assetLedger) {
    if (isRecord(asset) && isText(asset.assetId, 100)) assetCounts.set(asset.assetId, (assetCounts.get(asset.assetId) || 0) + 1);
  }
  let totalDuration = 0;

  for (let index = 0; index < scenes.length; index += 1) {
    const scene = scenes[index];
    const prefix = "Scene " + (index + 1) + ": ";
    if (!Object.prototype.hasOwnProperty.call(scenes, index) || !isRecord(scene)) {
      errors.push(prefix + "must be an object.");
      continue;
    }
    if (!isText(scene.sceneId, 80) || seen.has(scene.sceneId)) errors.push(prefix + "sceneId must be unique and non-empty.");
    else seen.add(scene.sceneId);
    if (!isText(scene.title, 160)) errors.push(prefix + "title is required.");
    if (!isText(scene.visualDescription, 1200)) errors.push(prefix + "visualDescription is required.");
    if (!Number.isInteger(scene.durationSeconds) || scene.durationSeconds < 1 || scene.durationSeconds > 900) {
      errors.push(prefix + "durationSeconds must be an integer from 1 to 900.");
    } else totalDuration += scene.durationSeconds;
    if (scene.narration !== undefined && (typeof scene.narration !== "string" || scene.narration.length > 3000)) {
      errors.push(prefix + "narration must be text up to 3000 characters.");
    }
    if (scene.dialogue !== undefined && (typeof scene.dialogue !== "string" || scene.dialogue.length > 3000)) {
      errors.push(prefix + "dialogue must be text up to 3000 characters.");
    }
    if (scene.onScreenText !== undefined && (typeof scene.onScreenText !== "string" || scene.onScreenText.length > 500)) {
      errors.push(prefix + "onScreenText must be text up to 500 characters.");
    }

    const sourceRefs = scene.sourceRefs ?? [];
    const validSourceRefs = Array.isArray(sourceRefs) ? sourceRefs : [];
    const factualClaims = scene.factualClaims ?? [];
    if (!isDenseArray(sourceRefs) || sourceRefs.some(ref => !Number.isInteger(ref) || ref < 0 || ref >= sourceLedger.length || !isRecord(sourceLedger[ref]))) {
      errors.push(prefix + "sourceRefs must be a dense list pointing to existing sourceLedger entries.");
    }
    if (!isDenseArray(factualClaims) || factualClaims.some(claim => !isText(claim, 500))) {
      errors.push(prefix + "factualClaims must contain non-empty statements up to 500 characters.");
    } else {
      for (const claim of factualClaims) {
        const supported = validSourceRefs.some(ref => Number.isInteger(ref) && ref >= 0 && ref < sourceLedger.length && Array.isArray(sourceLedger[ref]?.supports) && sourceLedger[ref].supports.includes(claim));
        if (!supported) errors.push(prefix + "factual claim has no exact supporting source statement: " + claim);
      }
    }
    const assetIds = scene.assetIds ?? [];
    if (!isDenseArray(assetIds) || assetIds.some(id => !isText(id, 100) || assetCounts.get(id) !== 1)) {
      errors.push(prefix + "assetIds must be a dense list referencing unique assetLedger records.");
    }
  }

  if (Number.isInteger(job?.targetDurationSeconds) && totalDuration !== job.targetDurationSeconds) {
    errors.push("Scene durations total " + totalDuration + " seconds; job target is " + job.targetDurationSeconds + " seconds.");
  }
  return errors;
}

function buildSourceEvidence(job, sourceRefs) {
  return sourceRefs.map(sourceRef => ({
    sourceRef,
    title: job.sourceLedger[sourceRef].title,
    url: new URL(job.sourceLedger[sourceRef].url).href,
    publisher: job.sourceLedger[sourceRef].publisher,
    accessedAt: job.sourceLedger[sourceRef].accessedAt,
    supports: [...job.sourceLedger[sourceRef].supports]
  }));
}

function buildAssetEvidence(job, assetIds) {
  return assetIds.map(assetId => ({
    ...job.assetLedger.find(asset => asset?.assetId === assetId)
  }));
}

function stableJson(value) {
  const normalize = item => {
    if (Array.isArray(item)) return item.map(entry => entry === undefined ? null : normalize(entry));
    if (isRecord(item)) {
      const normalized = Object.create(null);
      for (const key of Object.keys(item).sort((left, right) => left.localeCompare(right, "en"))) {
        const entry = item[key];
        if (entry !== undefined && typeof entry !== "function" && typeof entry !== "symbol") {
          normalized[key] = normalize(entry);
        }
      }
      return normalized;
    }
    return item;
  };
  return JSON.stringify(normalize(value));
}

function timecode(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const wholeSeconds = seconds % 60;
  return [hours, minutes, wholeSeconds].map(value => String(value).padStart(2, "0")).join(":");
}

/**
 * Build a deterministic, editable storyboard draft. This does not generate
 * media, call providers, certify facts, or approve rights/publication.
 */
export function createStoryboard(job, scenes, now = new Date()) {
  const errors = validateStoryboard(job, scenes);
  if (errors.length) throw new TypeError(errors.join(" "));
  let cursor = 0;
  const timedScenes = scenes.map(scene => {
    const startSeconds = cursor;
    cursor += scene.durationSeconds;
    const sourceRefs = [...(scene.sourceRefs ?? [])];
    const factualClaims = [...(scene.factualClaims ?? [])];
    const assetIds = [...(scene.assetIds ?? [])];
    return {
      ...scene,
      sourceRefs,
      sourceEvidence: buildSourceEvidence(job, sourceRefs),
      factualClaims,
      assetIds,
      assetEvidence: buildAssetEvidence(job, assetIds),
      startSeconds,
      endSeconds: cursor,
      startTimecode: timecode(startSeconds),
      endTimecode: timecode(cursor)
    };
  });
  return {
    storyboardId: job.jobId + "-storyboard-v1",
    jobId: job.jobId,
    version: 1,
    status: "draft",
    createdAt: now.toISOString(),
    targetDurationSeconds: job.targetDurationSeconds,
    aspectRatio: job.aspectRatio,
    locale: job.locale,
    scenes: timedScenes,
    reviewRequired: {
      factual: job.contentType === "documentary" || job.contentType === "islamic-education",
      rights: true,
      safety: true,
      humanApprovalBeforeGenerationOrRelease: true
    }
  };
}

function escapeMarkdownText(value) {
  const text = String(value ?? "").replaceAll("\r", " ").replaceAll("\n", " ");
  const special = "\\\\`*_{}[]()#+.!|<>~-&";
  return [...text].map(character => special.includes(character) ? "\\" + character : character).join("");
}

export function storyboardToMarkdown(storyboard, job) {
  if (!isRecord(storyboard) || !Array.isArray(storyboard.scenes)) {
    throw new TypeError("A valid storyboard object is required.");
  }
  if (!isRecord(job)) {
    throw new TypeError("The validated production job is required to export this storyboard.");
  }
  if (
    storyboard.jobId !== job.jobId ||
    storyboard.targetDurationSeconds !== job.targetDurationSeconds ||
    storyboard.aspectRatio !== job.aspectRatio ||
    storyboard.locale !== job.locale
  ) {
    throw new TypeError("Storyboard metadata no longer matches its validated production job.");
  }

  const validationErrors = validateStoryboard(job, storyboard.scenes);
  if (validationErrors.length) {
    throw new TypeError("Storyboard evidence is stale or invalid: " + validationErrors.join(" "));
  }
  for (const scene of storyboard.scenes) {
    const expectedSourceEvidence = buildSourceEvidence(job, scene.sourceRefs ?? []);
    const expectedAssetEvidence = buildAssetEvidence(job, scene.assetIds ?? []);
    if (
      stableJson(scene.sourceEvidence ?? []) !== stableJson(expectedSourceEvidence) ||
      stableJson(scene.assetEvidence ?? []) !== stableJson(expectedAssetEvidence)
    ) {
      throw new TypeError("Scene evidence no longer matches the validated production job; rebuild the storyboard before export.");
    }
  }

  const lines = [
    "# مخطط المشاهد — " + escapeMarkdownText(storyboard.jobId),
    "",
    "- الحالة: مسودة قابلة للمراجعة",
    "- المدة المستهدفة: " + storyboard.targetDurationSeconds + " ثانية",
    "- الأبعاد: " + escapeMarkdownText(storyboard.aspectRatio),
    "- اللغة: " + escapeMarkdownText(storyboard.locale),
    "- تنبيه: هذا مخطط إنتاج، وليس ملف فيديو مولّدًا.",
    ""
  ];
  let exportCursor = 0;
  for (const scene of storyboard.scenes) {
    if (!isRecord(scene) || !Number.isInteger(scene.durationSeconds) || scene.durationSeconds < 1) {
      throw new TypeError("Every exported scene must have a positive integer duration.");
    }
    const startTimecode = timecode(exportCursor);
    exportCursor += scene.durationSeconds;
    const endTimecode = timecode(exportCursor);
    lines.push(
      "## " + escapeMarkdownText(scene.sceneId) + " — " + escapeMarkdownText(scene.title),
      "",
      "- التوقيت: " + startTimecode + " → " + endTimecode,
      "- المدة: " + scene.durationSeconds + " ثانية",
      "- الوصف البصري: " + escapeMarkdownText(scene.visualDescription),
      "- التعليق الصوتي: " + escapeMarkdownText(scene.narration || "غير محدد"),
      "- الحوار: " + escapeMarkdownText(scene.dialogue || "لا يوجد"),
      "- النص الظاهر: " + escapeMarkdownText(scene.onScreenText || "لا يوجد"),
      "- الادعاءات الواقعية: " + (scene.factualClaims?.length ? scene.factualClaims.map(escapeMarkdownText).join("؛ ") : "لا توجد"),
      "- مراجع المصادر: " + (scene.sourceEvidence?.length ? scene.sourceEvidence.map(source => "[" + source.sourceRef + "] " + escapeMarkdownText(source.title) + " — " + escapeMarkdownText(source.publisher) + " — " + escapeMarkdownText(source.url) + " (اطلاع: " + escapeMarkdownText(source.accessedAt) + ")").join("؛ ") : "لا توجد"),
      "- الأصول المرتبطة: " + (scene.assetEvidence?.length ? scene.assetEvidence.map(asset => escapeMarkdownText(asset.assetId) + " (" + escapeMarkdownText(asset.kind) + ", " + escapeMarkdownText(asset.origin) + ", حالة الحقوق: " + escapeMarkdownText(asset.rightsStatus) + ")").join("؛ ") : "لا توجد"), 
      ""
    );
  }
  if (!Number.isInteger(storyboard.targetDurationSeconds) || exportCursor !== storyboard.targetDurationSeconds) {
    throw new TypeError("Exported scene durations must match the storyboard target duration.");
  }
  lines.push("## مراجعات لازمة قبل الإنتاج", "", "- التحقق من المصادر والادعاءات الواقعية.", "- مراجعة حقوق كل صورة وصوت ومقطع.", "- مراجعة السلامة والملاءمة.", "- موافقة بشرية قبل التوليد أو النشر.", "");
  return lines.join("\n");
}
