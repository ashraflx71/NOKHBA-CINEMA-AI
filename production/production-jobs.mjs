import { validateProvenanceLedger } from "./provenance-ledger.mjs";
import { preflightStoryboardAssets } from "./asset-preflight.mjs";
const APP_IDS = new Set(["nokhba-cinema-ai", "islamiyat"]);
const CONTENT_TYPES = new Set(["cartoon", "animation", "islamic-education", "documentary", "short-film", "feature-film"]);
const ASPECT_RATIOS = new Set(["9:16", "16:9", "1:1", "4:3"]);
const STATUSES = new Set(["draft", "researching", "scripting", "storyboard", "generating", "assembling", "reviewing", "ready", "blocked", "failed"]);
const CAPABILITIES = new Set(["text", "image", "video", "speech", "music", "assembly", "subtitles"]);
const MAX_BRIEF_CHARS = 6000;

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isNonEmpty = value => typeof value === "string" && value.trim().length > 0;
const isIsoDate = value => typeof value === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z"));
const isIsoDateTime = value => typeof value === "string" && !Number.isNaN(Date.parse(value)) && /T/.test(value);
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
    sourceLedger: Array.isArray(input.sourceLedger) ? input.sourceLedger : [],
    assetLedger: Array.isArray(input.assetLedger) ? input.assetLedger : [],
    providerPlan: Array.isArray(input.providerPlan) ? input.providerPlan : [],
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
  if (!isNonEmpty(job.jobId) || job.jobId.length > 100) errors.push("Invalid jobId.");
  if (!isNonEmpty(job.projectId) || job.projectId.length > 100) errors.push("Invalid projectId.");
  if (!APP_IDS.has(job.appId)) errors.push("Unsupported appId.");
  if (!CONTENT_TYPES.has(job.contentType)) errors.push("Unsupported contentType.");
  if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(job.locale || "")) errors.push("Invalid locale.");
  if (!isNonEmpty(job.brief) || job.brief.length > MAX_BRIEF_CHARS) errors.push("Invalid brief.");
  if (!isNonEmpty(job.audience) || job.audience.length > 300) errors.push("Invalid audience.");
  if (!Number.isInteger(job.targetDurationSeconds) || job.targetDurationSeconds < 5 || job.targetDurationSeconds > 14400) errors.push("Invalid targetDurationSeconds.");
  if (!ASPECT_RATIOS.has(job.aspectRatio)) errors.push("Unsupported aspectRatio.");
  if (!Array.isArray(job.sourceLedger) || job.sourceLedger.length > 100) errors.push("Invalid sourceLedger.");
  else job.sourceLedger.forEach((source, i) => {
    if (!isRecord(source) || !isNonEmpty(source.title) || !isHttpUrl(source.url) || !isNonEmpty(source.publisher) || !isIsoDate(source.accessedAt) || !Array.isArray(source.supports)) errors.push("Invalid sourceLedger entry " + i + ".");
  });
  if (!Array.isArray(job.assetLedger) || job.assetLedger.length > 500) errors.push("Invalid assetLedger.");
  else job.assetLedger.forEach((asset, i) => {
    if (!isRecord(asset) || !isNonEmpty(asset.assetId) || !["image","video","audio","font","text"].includes(asset.kind) || !["original","public-domain","licensed","user-provided"].includes(asset.origin) || !["verified","pending","restricted","rejected"].includes(asset.rightsStatus)) errors.push("Invalid assetLedger entry " + i + ".");
  });
  errors.push(...validateProvenanceLedger({ sourceLedger: job.sourceLedger, assetLedger: job.assetLedger }));
  if (!Array.isArray(job.providerPlan) || job.providerPlan.length > 20) errors.push("Invalid providerPlan.");
  else job.providerPlan.forEach((provider, i) => {
    if (!isRecord(provider) || !CAPABILITIES.has(provider.capability) || !isNonEmpty(provider.provider) || !isNonEmpty(provider.model) || typeof provider.freeTierVerified !== "boolean" || typeof provider.enabled !== "boolean") errors.push("Invalid providerPlan entry " + i + ".");
    else if (provider.enabled && !provider.freeTierVerified) errors.push("Provider " + i + " cannot be enabled before free-tier verification.");
  });
  if (!STATUSES.has(job.status)) errors.push("Invalid status.");
  if (!isIsoDateTime(job.createdAt) || !isIsoDateTime(job.updatedAt)) errors.push("Invalid timestamps.");
  if (Object.keys(job).some(key => /secret|api.?key|token|password/i.test(key))) errors.push("Secrets and credentials must never be stored in a production job.");
  return errors;
}

/**
 * Gate the transition from a completed storyboard to media assembly.
 * The caller must run this immediately before assembly and stop when allowed
 * is false. No media is generated or assembled by this validation function.
 */
export function canAssembleProductionJob(job, storyboard) {
  const jobErrors = validateProductionJob(job);
  if (jobErrors.length) return { allowed: false, reasons: jobErrors, assetIds: [] };
  const reasons = [];
  if (job.status !== "storyboard") reasons.push("Job must be in storyboard status before assembly preflight.");
  if (!isRecord(storyboard)) reasons.push("A storyboard object is required.");
  else {
    if (storyboard.jobId !== job.jobId) reasons.push("Storyboard jobId does not match the production job.");
    if (storyboard.status !== "draft") reasons.push("Only a draft storyboard can enter assembly preflight.");
  }
  if (reasons.length) return { allowed: false, reasons, assetIds: [] };
  const preflight = preflightStoryboardAssets({ assetLedger: job.assetLedger, scenes: storyboard.scenes });
  return { allowed: preflight.allowed, reasons: preflight.errors, assetIds: preflight.assetIds };
}

/** Block public delivery until source/rights checks are explicitly complete. */
export function canPreparePublicRelease(job) {
  const errors = validateProductionJob(job);
  if (errors.length) return { allowed: false, reasons: errors };
  if (job.status !== "ready") return { allowed: false, reasons: ["Job is not marked ready."] };
  if (job.assetLedger.some(asset => asset.rightsStatus !== "verified")) return { allowed: false, reasons: ["Every asset must have verified rights."] };
  if (job.contentType === "islamic-education" || job.contentType === "documentary") {
    if (!job.sourceLedger.length) return { allowed: false, reasons: ["Source ledger is required for factual content."] };
    if (!job.qualityReport || job.qualityReport.factualReview !== "passed") return { allowed: false, reasons: ["Factual source review has not passed."] };
  }
  if (!job.qualityReport || job.qualityReport.technicalReview !== "passed" || job.qualityReport.safetyReview !== "passed") {
    return { allowed: false, reasons: ["Technical and safety reviews must pass."] };
  }
  return { allowed: true, reasons: [] };
}
