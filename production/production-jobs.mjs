const APP_IDS = new Set(["nokhba-cinema-ai", "islamiyat"]);
const CONTENT_TYPES = new Set(["cartoon", "animation", "islamic-education", "documentary", "short-film", "feature-film"]);
const ASPECT_RATIOS = new Set(["9:16", "16:9", "1:1", "4:3"]);
const STATUSES = new Set(["draft", "researching", "scripting", "storyboard", "generating", "assembling", "reviewing", "ready", "blocked", "failed"]);
const CAPABILITIES = new Set(["text", "image", "video", "speech", "music", "assembly", "subtitles"]);
const MAX_BRIEF_CHARS = 6000;
const JOB_KEYS = new Set(["jobId", "projectId", "appId", "contentType", "locale", "brief", "audience", "targetDurationSeconds", "aspectRatio", "sourceLedger", "assetLedger", "providerPlan", "finalOutput", "humanApproval", "status", "qualityReport", "rightsReport", "createdAt", "updatedAt"]);
const FINAL_OUTPUT_KEYS = new Set(["assetId", "sha256", "mimeType", "durationSeconds", "verifiedAt"]);
const HUMAN_APPROVAL_KEYS = new Set(["reviewerId", "decision", "approvedAt"]);
const SOURCE_KEYS = new Set(["title", "url", "publisher", "accessedAt", "supports"]);
const ASSET_KEYS = new Set(["assetId", "kind", "origin", "rightsStatus", "license", "sourceUrl"]);
const PROVIDER_KEYS = new Set(["capability", "provider", "model", "freeTierVerified", "enabled", "estimatedUnits"]);
const CREDENTIAL_KEY = /secret|api.?key|token|password|authorization|credential/i;

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isNonEmpty = value => typeof value === "string" && value.trim().length > 0;
const hasOnlyKeys = (value, allowed) => Object.keys(value).every(key => allowed.has(key));
const isDenseArray = (value, maxLength) => Array.isArray(value) && value.length <= maxLength && Array.from({ length: value.length }, (_, index) => Object.prototype.hasOwnProperty.call(value, index)).every(Boolean);
const containsCredentialKey = (value, seen = new WeakSet()) => {
  if (!value || typeof value !== "object") return false;
  if (seen.has(value)) return true;
  seen.add(value);
  return Object.keys(value).some(key => CREDENTIAL_KEY.test(key) || containsCredentialKey(value[key], seen));
};
const isIsoDate = value => {
  if (typeof value !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const isIsoDateTime = value => {
  if (typeof value !== "string") return false;
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.([0-9]{1,3}))?(Z|[+-][0-9]{2}:[0-9]{2})$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, , zone] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const hour = Number(hourText), minute = Number(minuteText), second = Number(secondText);
  if (hour > 23 || minute > 59 || second > 59) return false;
  if (zone !== "Z") {
    const offsetHour = Number(zone.slice(1, 3));
    const offsetMinute = Number(zone.slice(4, 6));
    if (offsetHour > 23 || offsetMinute > 59) return false;
  }
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const isHttpUrl = value => { try { const url = new URL(value); return url.protocol === "https:" || url.protocol === "http:"; } catch { return false; } };

/**
 * Create a draft job only. Provider calls, billing, publishing, and secret access
 * are intentionally outside this module.
 */
export function createProductionJob(input, now = new Date()) {
  if (!isRecord(input)) throw new TypeError("Job input must be an object.");
  const required = ["jobId", "projectId", "appId", "contentType", "locale", "brief", "audience", "targetDurationSeconds", "aspectRatio"];
  for (const key of required) if (!(key in input)) throw new TypeError("Missing required field: " + key);
  const job = {
    jobId: input.jobId,
    projectId: input.projectId,
    appId: input.appId,
    contentType: input.contentType,
    locale: input.locale,
    brief: input.brief,
    audience: input.audience,
    targetDurationSeconds: input.targetDurationSeconds,
    aspectRatio: input.aspectRatio,
    sourceLedger: input.sourceLedger === undefined ? [] : input.sourceLedger,
    assetLedger: input.assetLedger === undefined ? [] : input.assetLedger,
    providerPlan: input.providerPlan === undefined ? [] : input.providerPlan,
    finalOutput: input.finalOutput === undefined ? null : input.finalOutput,
    humanApproval: input.humanApproval === undefined ? null : input.humanApproval,
    status: "draft",
    qualityReport: null,
    rightsReport: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  };
  const errors = validateProductionJob(job);
  if (errors.length) throw new TypeError(errors.join(" "));
  return job;
}

export function validateProductionJob(job) {
  const errors = [];
  if (!isRecord(job)) return ["Job must be an object."];
  if (!hasOnlyKeys(job, JOB_KEYS)) errors.push("Job contains undeclared fields.");
  if (containsCredentialKey(job)) errors.push("Secrets and credentials must never be stored in a production job.");
  if (!isNonEmpty(job.jobId) || job.jobId.length < 8 || job.jobId.length > 100) errors.push("Invalid jobId.");
  if (!isNonEmpty(job.projectId) || job.projectId.length > 100) errors.push("Invalid projectId.");
  if (!APP_IDS.has(job.appId)) errors.push("Unsupported appId.");
  if (!CONTENT_TYPES.has(job.contentType)) errors.push("Unsupported contentType.");
  if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(job.locale || "")) errors.push("Invalid locale.");
  if (!isNonEmpty(job.brief) || job.brief.length > MAX_BRIEF_CHARS) errors.push("Invalid brief.");
  if (!isNonEmpty(job.audience) || job.audience.length > 300) errors.push("Invalid audience.");
  if (!Number.isInteger(job.targetDurationSeconds) || job.targetDurationSeconds < 5 || job.targetDurationSeconds > 14400) errors.push("Invalid targetDurationSeconds.");
  if (!ASPECT_RATIOS.has(job.aspectRatio)) errors.push("Unsupported aspectRatio.");
  if (!isDenseArray(job.sourceLedger, 100) || job.sourceLedger.length > 100) errors.push("Invalid sourceLedger.");
  else job.sourceLedger.forEach((source, i) => {
    if (!isRecord(source) || !hasOnlyKeys(source, SOURCE_KEYS) || !isNonEmpty(source.title) || source.title.length > 300 || !isHttpUrl(source.url) || !isNonEmpty(source.publisher) || source.publisher.length > 200 || !isIsoDate(source.accessedAt) || !isDenseArray(source.supports, 30) || source.supports.length > 30 || source.supports.some(item => typeof item !== "string" || item.length > 500)) errors.push("Invalid sourceLedger entry " + i + ".");
  });
  if (!isDenseArray(job.assetLedger, 500) || job.assetLedger.length > 500) errors.push("Invalid assetLedger.");
  else job.assetLedger.forEach((asset, i) => {
    if (!isRecord(asset) || !hasOnlyKeys(asset, ASSET_KEYS) || !isNonEmpty(asset.assetId) || asset.assetId.length > 100 || !["image","video","audio","font","text"].includes(asset.kind) || !["original","public-domain","licensed","user-provided"].includes(asset.origin) || !["verified","pending","restricted","rejected"].includes(asset.rightsStatus)) {
      errors.push("Invalid assetLedger entry " + i + ".");
      return;
    }
    if (Object.hasOwn(asset, "license") && asset.license !== null && (typeof asset.license !== "string" || asset.license.length > 300)) errors.push("Invalid assetLedger license " + i + ".");
    if (Object.hasOwn(asset, "sourceUrl") && asset.sourceUrl !== null && (typeof asset.sourceUrl !== "string" || !isHttpUrl(asset.sourceUrl))) errors.push("Invalid assetLedger sourceUrl " + i + ".");
  });
  if (!isDenseArray(job.providerPlan, 20) || job.providerPlan.length > 20) errors.push("Invalid providerPlan.");
  else job.providerPlan.forEach((provider, i) => {
    if (!isRecord(provider) || !hasOnlyKeys(provider, PROVIDER_KEYS) || !CAPABILITIES.has(provider.capability) || !isNonEmpty(provider.provider) || provider.provider.length > 100 || !isNonEmpty(provider.model) || provider.model.length > 150 || typeof provider.freeTierVerified !== "boolean" || typeof provider.enabled !== "boolean" || (Object.hasOwn(provider, "estimatedUnits") && provider.estimatedUnits !== null && (!Number.isInteger(provider.estimatedUnits) || provider.estimatedUnits < 0))) errors.push("Invalid providerPlan entry " + i + ".");
    else if (provider.enabled && !provider.freeTierVerified) errors.push("Provider " + i + " cannot be enabled before free-tier verification.");
  });
  if (job.finalOutput !== null) {
    const output = job.finalOutput;
    if (!isRecord(output) || !hasOnlyKeys(output, FINAL_OUTPUT_KEYS) ||
        !isNonEmpty(output.assetId) || output.assetId.length > 100 ||
        typeof output.sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(output.sha256) ||
        !["video/mp4", "video/webm"].includes(output.mimeType) ||
        !Number.isInteger(output.durationSeconds) || output.durationSeconds < 1 || output.durationSeconds > 14400 ||
        !isIsoDateTime(output.verifiedAt)) {
      errors.push("Invalid finalOutput evidence.");
    } else {
      const matchingAssets = job.assetLedger.filter(asset => asset.assetId === output.assetId);
      if (matchingAssets.length !== 1 || matchingAssets[0].kind !== "video") {
        errors.push("finalOutput must reference exactly one video asset in assetLedger.");
      }
      if (output.durationSeconds !== job.targetDurationSeconds) {
        errors.push("finalOutput duration must match the production target duration.");
      }
    }
  }
  if (job.humanApproval !== null) {
    const approval = job.humanApproval;
    if (!isRecord(approval) || !hasOnlyKeys(approval, HUMAN_APPROVAL_KEYS) ||
        !isNonEmpty(approval.reviewerId) || approval.reviewerId.length > 100 ||
        approval.decision !== "approved" || !isIsoDateTime(approval.approvedAt)) {
      errors.push("Invalid humanApproval evidence.");
    }
  }
  if (!STATUSES.has(job.status)) errors.push("Invalid status.");
  if (!isIsoDateTime(job.createdAt) || !isIsoDateTime(job.updatedAt)) errors.push("Invalid timestamps.");
  return errors;
}

/** Block public delivery until source/rights checks are explicitly complete. */
export function canPreparePublicRelease(job) {
  const errors = validateProductionJob(job);
  if (errors.length) return { allowed: false, reasons: errors };
  if (job.status !== "ready") return { allowed: false, reasons: ["Job is not marked ready."] };
  if (!job.finalOutput) return { allowed: false, reasons: ["A verified final video file is required before public release."] };
  if (!job.humanApproval) return { allowed: false, reasons: ["Explicit human approval is required before public release."] };
  if (job.assetLedger.some(asset => asset.rightsStatus !== "verified")) return { allowed: false, reasons: ["Every asset must have verified rights."] };
  if (job.assetLedger.some(asset => asset.origin !== "original" && (!isNonEmpty(asset.license) || !isHttpUrl(asset.sourceUrl)))) {
    return { allowed: false, reasons: ["Every external asset needs license and source metadata."] };
  }
  if (job.contentType === "islamic-education" || job.contentType === "documentary") {
    if (!job.sourceLedger.length) return { allowed: false, reasons: ["Source ledger is required for factual content."] };
    if (!job.qualityReport || job.qualityReport.factualReview !== "passed") return { allowed: false, reasons: ["Factual source review has not passed."] };
  }
  if (!job.qualityReport || job.qualityReport.technicalReview !== "passed" || job.qualityReport.safetyReview !== "passed") {
    return { allowed: false, reasons: ["Technical and safety reviews must pass."] };
  }
  return { allowed: true, reasons: [] };
}
