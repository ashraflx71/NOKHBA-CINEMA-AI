import { validateAssetLedger } from "./provenance-ledger.mjs";

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = value => typeof value === "string" && value.trim().length > 0 && value.length <= 100;

/**
 * Final asset gate immediately before assembly.
 * Only assets referenced by the supplied scenes must have verified rights;
 * every ledger entry must still be structurally valid. This records a human
 * review and cannot independently prove ownership, license scope, or legality.
 */
export function preflightStoryboardAssets(input = {}) {
  if (!isRecord(input)) {
    return { allowed: false, errors: ["بيانات فحص الأصول غير صالحة."], assetIds: [] };
  }
  const { assetLedger = [], scenes = [] } = input;
  const errors = [];
  if (!Array.isArray(assetLedger) || assetLedger.length > 500) {
    return { allowed: false, errors: ["سجل الأصول غير صالح أو تجاوز 500 أصل."], assetIds: [] };
  }
  if (!Array.isArray(scenes) || scenes.length < 1 || scenes.length > 120) {
    return { allowed: false, errors: ["يجب توفير مشهد واحد على الأقل ولا يزيد العدد على 120."], assetIds: [] };
  }

  // Array iteration helpers such as forEach skip sparse slots. Treat every
  // missing slot as malformed input so it cannot bypass the final gate.
  for (let index = 0; index < assetLedger.length; index++) {
    if (!Object.hasOwn(assetLedger, index)) {
      errors.push("سجل الأصول يحتوي على خانة فارغة عند الموضع " + (index + 1) + ".");
    }
  }
  for (let index = 0; index < scenes.length; index++) {
    if (!Object.hasOwn(scenes, index)) {
      errors.push("قائمة المشاهد تحتوي على مشهد مفقود عند الموضع " + (index + 1) + ".");
    }
  }

  errors.push(...validateAssetLedger(assetLedger));
  const byId = new Map();
  for (const asset of assetLedger) {
    if (isRecord(asset) && isText(asset.assetId) && !byId.has(asset.assetId)) {
      byId.set(asset.assetId, asset);
    }
  }

  const used = new Set();
  scenes.forEach((scene, index) => {
    const prefix = "المشهد " + (index + 1) + ": ";
    if (!isRecord(scene)) {
      errors.push(prefix + "بيانات المشهد غير صالحة.");
      return;
    }
    if (!Array.isArray(scene.assetIds) || scene.assetIds.length < 1) {
      errors.push(prefix + "يجب ربط أصل واحد على الأقل قبل التجميع.");
      return;
    }
    if (scene.assetIds.length > 500) {
      errors.push(prefix + "عدد مراجع الأصول يتجاوز الحد الأقصى وهو 500.");
      return;
    }
    const sceneIds = new Set();
    for (const assetId of scene.assetIds) {
      if (!isText(assetId)) {
        errors.push(prefix + "معرّف الأصل غير صالح.");
        continue;
      }
      if (sceneIds.has(assetId)) {
        errors.push(prefix + "معرّف الأصل مكرر داخل المشهد: " + assetId);
        continue;
      }
      sceneIds.add(assetId);
      used.add(assetId);
      const asset = byId.get(assetId);
      if (!asset) {
        errors.push(prefix + "الأصل غير موجود في سجل الأصول: " + assetId);
        continue;
      }
      if (asset.rightsStatus !== "verified") {
        errors.push(prefix + "تم حظر الأصل " + assetId + " لأن حقوقه ليست موثقة (الحالة: " + String(asset.rightsStatus) + ").");
      }
    }
  });

  if (used.size === 0) errors.push("لا توجد أصول مرتبطة بالمشاهد؛ لا يمكن بدء التجميع.");
  const allowed = errors.length === 0;
  // Never return an assembly candidate list when any validation fails.
  return { allowed, errors, assetIds: allowed ? [...used] : [] };
}
