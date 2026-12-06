import { validateProductionJob } from "./production-jobs.mjs";

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const MAX_SCENES = 120;
const MAX_SOURCE_REFS_PER_SCENE = 100;
const MAX_FACTUAL_CLAIMS_PER_SCENE = 50;
const MAX_SOURCE_SUPPORTS = 100;
const MAX_SOURCE_SUPPORT_CHARS = 500;

const isDenseArray = value => {
  if (!Array.isArray(value)) return false;
  for (let index = 0; index < value.length; index += 1) {
    if (!Object.prototype.hasOwnProperty.call(value, index)) return false;
  }
  return true;
};
const isValidSupportList = supports => Array.isArray(supports)
  && supports.length <= MAX_SOURCE_SUPPORTS
  && isDenseArray(supports)
  && supports.every(support => isText(support, MAX_SOURCE_SUPPORT_CHARS));
const copySupportValuesByIndex = supports => Array.from({ length: supports.length }, (_, index) => supports[index]);
const sourceIdentity = source => JSON.stringify([source?.title, source?.url, source?.publisher, source?.accessedAt, Array.isArray(source?.supports) ? copySupportValuesByIndex(source.supports) : source?.supports]);
const hasBoundedSourceIdentity = source => isRecord(source)
  && isText(source.title, 500)
  && isText(source.url, 2000)
  && isText(source.publisher, 300)
  && isText(source.accessedAt, 10)
  && isValidSupportList(source.supports);

function escapeMarkdownInline(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/[\\\x60*_{}\[\]()#+\-!|]/g, character => "\\" + character)
    .replace(/[\r\n]+/g, " ");
}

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
  const assets = new Set(assetLedger.map(asset => asset?.assetId));
  let totalDuration = 0;

  for (let index = 0; index < scenes.length; index += 1) {
    const scene = scenes[index];
    const prefix = "Scene " + (index + 1) + ": ";
    if (!isRecord(scene)) {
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
    if (!Array.isArray(sourceRefs) || sourceRefs.length > MAX_SOURCE_REFS_PER_SCENE || !isDenseArray(sourceRefs) || sourceRefs.some(ref => !Number.isInteger(ref) || ref < 0 || ref >= sourceLedger.length)) {
      errors.push(prefix + "sourceRefs must point to existing sourceLedger entries.");
    } else {
      for (const ref of sourceRefs) {
        if (!isValidSupportList(sourceLedger[ref]?.supports)) {
          errors.push(prefix + "cited source support data exceeds storyboard limits.");
        } else if (!hasBoundedSourceIdentity(sourceLedger[ref])) {
          errors.push(prefix + "cited source metadata exceeds storyboard limits.");
        }
      }
    }
    if (!Array.isArray(factualClaims) || factualClaims.length > MAX_FACTUAL_CLAIMS_PER_SCENE || !isDenseArray(factualClaims) || factualClaims.some(claim => !isText(claim, 500))) {
      errors.push(prefix + "factualClaims must contain non-empty statements up to 500 characters.");
    } else {
      for (const claim of factualClaims) {
        const supported = validSourceRefs.some(ref => Number.isInteger(ref)
          && ref >= 0
          && ref < sourceLedger.length
          && isValidSupportList(sourceLedger[ref]?.supports)
          && Array.prototype.includes.call(sourceLedger[ref].supports, claim));
        if (!supported) errors.push(prefix + "factual claim has no exact supporting source statement: " + claim);
      }
    }
    const assetIds = scene.assetIds ?? [];
    if (!Array.isArray(assetIds) || !isDenseArray(assetIds) || assetIds.some(id => !isText(id, 100) || !assets.has(id))) {
      errors.push(prefix + "assetIds must reference assets in the job assetLedger.");
    }
  }

  if (Number.isInteger(job?.targetDurationSeconds) && totalDuration !== job.targetDurationSeconds) {
    errors.push("Scene durations total " + totalDuration + " seconds; job target is " + job.targetDurationSeconds + " seconds.");
  }
  return errors;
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
function snapshotArrayByIndex(values, maxLength) {
  if (!Array.isArray(values)) return values;
  const length = values.length;
  if (length > maxLength) return values;
  const snapshot = new Array(length);
  for (let index = 0; index < length; index += 1) {
    if (Object.prototype.hasOwnProperty.call(values, index)) snapshot[index] = values[index];
  }
  return snapshot;
}

function snapshotScenes(scenes) {
  if (!Array.isArray(scenes)) return scenes;
  const sceneCount = scenes.length;
  if (sceneCount > MAX_SCENES) return scenes;
  const snapshot = new Array(sceneCount);
  for (let index = 0; index < sceneCount; index += 1) {
    if (!Object.prototype.hasOwnProperty.call(scenes, index)) continue;
    const scene = scenes[index];
    if (!isRecord(scene)) {
      snapshot[index] = scene;
      continue;
    }
    const sceneSnapshot = { ...scene };
    sceneSnapshot.sourceRefs = snapshotArrayByIndex(sceneSnapshot.sourceRefs, MAX_SOURCE_REFS_PER_SCENE);
    sceneSnapshot.factualClaims = snapshotArrayByIndex(sceneSnapshot.factualClaims, MAX_FACTUAL_CLAIMS_PER_SCENE);
    sceneSnapshot.assetIds = snapshotArrayByIndex(sceneSnapshot.assetIds, 100);
    snapshot[index] = sceneSnapshot;
  }
  return snapshot;
}

function snapshotSourceLedger(sourceLedger, scenes) {
  if (!Array.isArray(sourceLedger)) return sourceLedger;
  const ledgerLength = sourceLedger.length;
  if (ledgerLength > 100) return sourceLedger;

  const citedSourceIndexes = new Set();
  if (Array.isArray(scenes)) {
    const sceneCount = Math.min(scenes.length, MAX_SCENES);
    for (let sceneIndex = 0; sceneIndex < sceneCount; sceneIndex += 1) {
      const scene = scenes[sceneIndex];
      const refs = scene?.sourceRefs;
      if (!Array.isArray(refs)) continue;
      const refCount = Math.min(refs.length, MAX_SOURCE_REFS_PER_SCENE);
      for (let refIndex = 0; refIndex < refCount; refIndex += 1) {
        const ref = refs[refIndex];
        if (Number.isInteger(ref) && ref >= 0 && ref < ledgerLength) citedSourceIndexes.add(ref);
      }
    }
  }

  const snapshot = new Array(ledgerLength);
  for (let index = 0; index < ledgerLength; index += 1) {
    if (!Object.prototype.hasOwnProperty.call(sourceLedger, index)) continue;
    const source = sourceLedger[index];
    if (!isRecord(source)) {
      snapshot[index] = source;
      continue;
    }
    const isCited = citedSourceIndexes.has(index);
    const supports = source.supports;
    snapshot[index] = {
      title: source.title,
      url: source.url,
      publisher: source.publisher,
      accessedAt: source.accessedAt,
      supports: isCited
        && Array.isArray(supports)
        && supports.length <= MAX_SOURCE_SUPPORTS
        && isDenseArray(supports)
        ? copySupportValuesByIndex(supports)
        : supports
    };
  }
  return snapshot;
}

export function createStoryboard(job, scenes, now = new Date()) {
  const stableScenes = snapshotScenes(scenes);
  const sourceLedgerSnapshot = isRecord(job) ? snapshotSourceLedger(job.sourceLedger, stableScenes) : undefined;
  let stableJob = job;
  if (isRecord(job)) {
    const descriptors = Object.getOwnPropertyDescriptors(job);
    descriptors.sourceLedger = {
      value: sourceLedgerSnapshot,
      enumerable: true,
      writable: true,
      configurable: true
    };
    stableJob = Object.create(Object.getPrototypeOf(job));
    Object.defineProperties(stableJob, descriptors);
  }
  const errors = validateStoryboard(stableJob, stableScenes);
  if (errors.length) throw new TypeError(errors.join(" "));
  const usedSourceRefs = new Set();
  for (const scene of stableScenes) {
    for (const ref of scene.sourceRefs ?? []) usedSourceRefs.add(ref);
  }
  let cursor = 0;
  const timedScenes = stableScenes.map(scene => {
    const startSeconds = cursor;
    cursor += scene.durationSeconds;
    return {
      ...scene,
      sourceRefs: [...(scene.sourceRefs ?? [])],
      factualClaims: [...(scene.factualClaims ?? [])],
      assetIds: [...(scene.assetIds ?? [])],
      startSeconds,
      endSeconds: cursor,
      startTimecode: timecode(startSeconds),
      endTimecode: timecode(cursor)
    };
  });
  const sourceLedger = (stableJob.sourceLedger ?? []).map((source, index) => usedSourceRefs.has(index) ? ({
    title: source.title,
    url: source.url,
    publisher: source.publisher,
    accessedAt: source.accessedAt,
    supports: copySupportValuesByIndex(source.supports)
  }) : null);
  return {
    storyboardId: stableJob.jobId + "-storyboard-v1",
    jobId: stableJob.jobId,
    version: 1,
    status: "draft",
    createdAt: now.toISOString(),
    targetDurationSeconds: stableJob.targetDurationSeconds,
    aspectRatio: stableJob.aspectRatio,
    locale: stableJob.locale,
    sourceLedger,
    sourceLedgerSnapshot: sourceLedger.map(source => source ? sourceIdentity(source) : null),
    scenes: timedScenes,
    reviewRequired: {
      factual: stableJob.contentType === "documentary" || stableJob.contentType === "islamic-education",
      rights: true,
      safety: true,
      humanApprovalBeforeGenerationOrRelease: true
    }
  };
}

export function storyboardToMarkdown(storyboard) {
  if (!isRecord(storyboard) || !Array.isArray(storyboard.scenes) || storyboard.scenes.length > MAX_SCENES) {
    throw new TypeError("A valid storyboard object is required.");
  }
  const lines = [
    "# مخطط المشاهد — " + escapeMarkdownInline(storyboard.jobId),
    "",
    "- الحالة: مسودة قابلة للمراجعة",
    "- المدة المستهدفة: " + escapeMarkdownInline(storyboard.targetDurationSeconds) + " ثانية",
    "- الأبعاد: " + escapeMarkdownInline(storyboard.aspectRatio),
    "- اللغة: " + escapeMarkdownInline(storyboard.locale),
    "- تنبيه: هذا مخطط إنتاج، وليس ملف فيديو مولّدًا.",
    "- تنبيه المصادر: مطابقة الادعاءات داخل المسودة ليست تصديقًا مستقلاً على صحة المصدر أو محتواه.",
    ""
  ];
  for (const scene of storyboard.scenes) {
    if (!isRecord(scene)) throw new TypeError("Storyboard scenes must be objects.");
    if (scene.sourceRefs !== undefined && (!Array.isArray(scene.sourceRefs) || scene.sourceRefs.length > MAX_SOURCE_REFS_PER_SCENE || !isDenseArray(scene.sourceRefs))) throw new TypeError("Scene source references exceed the export limit.");
    if (scene.factualClaims !== undefined && (!Array.isArray(scene.factualClaims) || scene.factualClaims.length > MAX_FACTUAL_CLAIMS_PER_SCENE || !isDenseArray(scene.factualClaims) || scene.factualClaims.some(claim => !isText(claim, 500)))) throw new TypeError("Scene factual claims exceed the export limit.");
    const rawSourceRefs = Array.isArray(scene.sourceRefs) ? [...new Set(scene.sourceRefs.filter(ref => Number.isInteger(ref) && ref >= 0))] : [];
    const hasSourceSnapshot = Array.isArray(storyboard.sourceLedger)
      && Array.isArray(storyboard.sourceLedgerSnapshot)
      && storyboard.sourceLedger.length === storyboard.sourceLedgerSnapshot.length;
    const sourceRefs = hasSourceSnapshot
      ? rawSourceRefs.filter(ref => ref < storyboard.sourceLedger.length
        && hasBoundedSourceIdentity(storyboard.sourceLedger[ref])
        && storyboard.sourceLedgerSnapshot[ref] === sourceIdentity(storyboard.sourceLedger[ref]))
      : rawSourceRefs;
    const unverifiedSourceRefs = hasSourceSnapshot
      ? rawSourceRefs.filter(ref => !sourceRefs.includes(ref))
      : [];
    const factualClaims = Array.isArray(scene.factualClaims) ? scene.factualClaims : [];
    const supportsByRef = new Map();
    if (hasSourceSnapshot) {
      for (const ref of sourceRefs) {
        const supports = storyboard.sourceLedger[ref]?.supports;
        if (isValidSupportList(supports)) supportsByRef.set(ref, new Set(copySupportValuesByIndex(supports)));
      }
    }
    lines.push(
      "## " + escapeMarkdownInline(scene.sceneId) + " — " + escapeMarkdownInline(scene.title),
      "",
      "- التوقيت: " + escapeMarkdownInline(scene.startTimecode) + " → " + escapeMarkdownInline(scene.endTimecode),
      "- المدة: " + escapeMarkdownInline(scene.durationSeconds) + " ثانية",
      "- الوصف البصري: " + escapeMarkdownInline(scene.visualDescription),
      "- التعليق الصوتي: " + escapeMarkdownInline(scene.narration || "غير محدد"),
      "- الحوار: " + escapeMarkdownInline(scene.dialogue || "لا يوجد"),
      "- النص الظاهر: " + escapeMarkdownInline(scene.onScreenText || "لا يوجد"),
      "- الادعاءات الواقعية ومراجعها: " + (factualClaims.length
        ? "\n" + factualClaims.map(claim => {
            const refs = sourceRefs.filter(ref => supportsByRef.get(ref)?.has(claim));
            return "  - نص الادعاء: " + escapeMarkdownInline(claim)
              + "\n    - مراجع المطابقة: " + (refs.length ? refs.join(", ") : "غير محدد");
          }).join("\n")
        : "لا توجد"),
      "- مراجع المصادر: " + escapeMarkdownInline(rawSourceRefs.length ? rawSourceRefs.join(", ") : "لا توجد"),
      ...(unverifiedSourceRefs.length ? ["- تنبيه المصادر: تعذر التحقق من المراجع " + escapeMarkdownInline(unverifiedSourceRefs.join(", ")) + "؛ أُبقيت أرقامها للمراجعة دون اعتماد مطابقتها."] : []),
      ...(hasSourceSnapshot ? [] : (rawSourceRefs.length ? ["- تنبيه المصادر: مسودة قديمة أو غير مكتملة؛ أُبقيت أرقام المراجع كما هي دون اعتماد مطابقة الادعاءات."] : [])),
      "- الأصول المرتبطة: " + escapeMarkdownInline(Array.isArray(scene.assetIds) ? scene.assetIds.join(", ") : "لا توجد"),
      ""
    );
  }
  lines.push("## مراجعات لازمة قبل الإنتاج", "", "- التحقق من المصادر والادعاءات الواقعية.", "- مراجعة حقوق كل صورة وصوت ومقطع.", "- مراجعة السلامة والملاءمة.", "- موافقة بشرية قبل التوليد أو النشر.", "");
  return lines.join("\n");
}
