const SOURCE_LIMIT = 100;
const ASSET_LIMIT = 500;
const SOURCE_KINDS = new Set(["image", "video", "audio", "font", "text"]);
const ORIGINS = new Set(["original", "public-domain", "licensed", "user-provided"]);
const RIGHTS = new Set(["verified", "pending", "restricted", "rejected"]);
const RIGHTS_BASES = new Set(["original-created", "public-domain-evidence", "license-grant", "user-ownership"]);

const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const https = value => {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
};
const isoDate = value => {
  if (typeof value !== "string" || value.length !== 10 || value[4] !== "-" || value[7] !== "-") return false;
  const digits = value.slice(0, 4) + value.slice(5, 7) + value.slice(8, 10);
  if ([...digits].some(character => character < "0" || character > "9")) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

/** Validate provenance records; validation is not legal advice or proof that a source is truthful. */
export function validateSourceLedger(sources) {
  const errors = [];
  if (!Array.isArray(sources) || sources.length > SOURCE_LIMIT) return ["سجل المصادر يجب أن يكون قائمة لا تتجاوز 100 مصدر."];
  sources.forEach((source, index) => {
    const p = "المصدر " + (index + 1) + ": ";
    if (!record(source)) { errors.push(p + "بيانات المصدر غير صالحة."); return; }
    if (!text(source.title, 300)) errors.push(p + "العنوان مطلوب (حتى 300 حرف).");
    if (!https(source.url)) errors.push(p + "الرابط يجب أن يكون HTTPS.");
    if (!text(source.publisher, 200)) errors.push(p + "اسم الناشر مطلوب.");
    if (!isoDate(source.accessedAt)) errors.push(p + "تاريخ الاطلاع غير صالح بصيغة YYYY-MM-DD.");
    if (!Array.isArray(source.supports) || source.supports.length < 1 || source.supports.length > 30 || source.supports.some(item => !text(item, 500))) {
      errors.push(p + "أضف حتى 30 عبارة دعم واضحة، كل واحدة حتى 500 حرف.");
    }
  });
  return errors;
}

/**
 * A verified rights status requires a declared basis and evidence note.
 * The app records the user's review; it cannot independently certify ownership,
 * license scope, public-domain status, or legal permission.
 */
export function validateAssetLedger(assets) {
  const errors = [];
  if (!Array.isArray(assets) || assets.length > ASSET_LIMIT) return ["سجل الأصول يجب أن يكون قائمة لا تتجاوز 500 أصل."];
  const ids = new Set();
  assets.forEach((asset, index) => {
    const p = "الأصل " + (index + 1) + ": ";
    if (!record(asset)) { errors.push(p + "بيانات الأصل غير صالحة."); return; }
    if (!text(asset.assetId, 100) || ids.has(asset.assetId)) errors.push(p + "معرّف الأصل مطلوب ويجب ألا يتكرر.");
    else ids.add(asset.assetId);
    if (!SOURCE_KINDS.has(asset.kind)) errors.push(p + "نوع الأصل غير مدعوم.");
    if (!ORIGINS.has(asset.origin)) errors.push(p + "مصدر الأصل غير محدد بشكل صحيح.");
    if (!RIGHTS.has(asset.rightsStatus)) errors.push(p + "حالة الحقوق غير صالحة.");
    if (asset.sourceUrl !== undefined && asset.sourceUrl !== null && asset.sourceUrl !== "" && !https(asset.sourceUrl)) errors.push(p + "رابط الأصل يجب أن يكون HTTPS.");
    if (asset.evidenceUrl !== undefined && asset.evidenceUrl !== null && asset.evidenceUrl !== "" && !https(asset.evidenceUrl)) errors.push(p + "رابط إثبات الترخيص يجب أن يكون HTTPS.");
    if (asset.license !== undefined && asset.license !== null && asset.license !== "" && !text(asset.license, 300)) errors.push(p + "بيان الترخيص يتجاوز الحد المسموح.");
    if (asset.creator !== undefined && asset.creator !== null && asset.creator !== "" && !text(asset.creator, 200)) errors.push(p + "بيان المنشئ غير صالح.");
    if (asset.attribution !== undefined && asset.attribution !== null && asset.attribution !== "" && !text(asset.attribution, 500)) errors.push(p + "بيان النسب أو الإسناد غير صالح.");
    if (asset.evidenceNote !== undefined && asset.evidenceNote !== null && asset.evidenceNote !== "" && !text(asset.evidenceNote, 1000)) errors.push(p + "ملاحظة الإثبات غير صالحة.");
    if (asset.rightsStatus === "verified") {
      if (!RIGHTS_BASES.has(asset.rightsBasis)) errors.push(p + "لا يمكن اعتماد الحقوق دون تحديد أساس الإثبات.");
      if (!text(asset.evidenceNote, 1000)) errors.push(p + "يلزم تدوين دليل مراجعة الحقوق قبل اختيار «تم التحقق».");
      if (asset.rightsBasis === "original-created" && (!text(asset.creator, 200) || asset.origin !== "original")) errors.push(p + "للعمل الأصلي اذكر المنشئ واجعل المصدر «أصلي من إنتاجنا».");
      if (asset.rightsBasis === "public-domain-evidence" && (asset.origin !== "public-domain" || (!https(asset.evidenceUrl) && !text(asset.evidenceNote, 1000)))) errors.push(p + "للمجال العام يلزم مصدر إثبات واضح.");
      if (asset.rightsBasis === "license-grant" && (asset.origin !== "licensed" || !text(asset.license, 300) || (!https(asset.evidenceUrl) && !https(asset.sourceUrl)))) errors.push(p + "للأصل المرخص يلزم اسم الترخيص ورابط المصدر أو الإثبات.");
      if (asset.rightsBasis === "user-ownership" && (asset.origin !== "user-provided" || !text(asset.evidenceNote, 1000))) errors.push(p + "للملف المقدم من المستخدم يلزم تأكيد مكتوب بامتلاك الحقوق أو الإذن.");
    }
    if (["restricted", "rejected"].includes(asset.rightsStatus) && !text(asset.evidenceNote, 1000)) errors.push(p + "دوّن سبب التقييد أو الرفض.");
  });
  return errors;
}

export function validateProvenanceLedger({ sourceLedger = [], assetLedger = [] } = {}) {
  return [...validateSourceLedger(sourceLedger), ...validateAssetLedger(assetLedger)];
}

export function summarizeProvenance({ sourceLedger = [], assetLedger = [] } = {}) {
  const rights = { verified: 0, pending: 0, restricted: 0, rejected: 0 };
  for (const asset of assetLedger) if (asset && Object.hasOwn(rights, asset.rightsStatus)) rights[asset.rightsStatus]++;
  return {
    sourceCount: sourceLedger.length,
    assetCount: assetLedger.length,
    rights,
    allAssetsVerified: assetLedger.length > 0 && rights.verified === assetLedger.length,
    readyForProductionReview: assetLedger.length > 0 && rights.verified === assetLedger.length
  };
}
