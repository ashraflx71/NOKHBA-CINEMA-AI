import { isCommerciallyShareableLicense } from "./license-policy.mjs";

const ARCHIVE_IDENTIFIER_PATTERN = /^[a-zA-Z0-9._-]{1,120}$/;

export function getArchiveEmbedUrl(selection) {
  if (!selection || typeof selection !== "object") return null;
  const identifier = selection.identifier;
  if (typeof identifier !== "string" || !ARCHIVE_IDENTIFIER_PATTERN.test(identifier)) return null;
  if (!isCommerciallyShareableLicense(selection.license)) return null;
  return "https://archive.org/embed/" + encodeURIComponent(identifier);
}

function readSelection(storage) {
  try {
    const raw = storage.getItem("nokhbaCinemaHomeSelection");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function initCinemaPlayerBridge({
  documentRef = globalThis.document,
  storage
} = {}) {
  let activeStorage = storage;
  if (!activeStorage) {
    try {
      activeStorage = globalThis.localStorage;
    } catch {
      return;
    }
  }
  if (!documentRef || !activeStorage) return;

  const iframe = documentRef.querySelector("#watch .player-frame iframe");
  if (!iframe) return;

  const selection = readSelection(activeStorage);
  const embedUrl = getArchiveEmbedUrl(selection);
  if (!embedUrl) return;

  const title = typeof selection.title === "string"
    ? selection.title.slice(0, 180)
    : selection.identifier;

  iframe.src = embedUrl;
  iframe.title = "مشغّل نخبة — " + title;
  iframe.hidden = false;
  const placeholder = documentRef.querySelector("#watch .player-placeholder");
  if (placeholder) placeholder.hidden = true;
  const watchSection = documentRef.querySelector("#watch");
  if (watchSection) watchSection.style.display = "block";

  const heading = documentRef.querySelector("#watch .player-info h3");
  if (heading) heading.textContent = title;

  const description = documentRef.querySelector("#watch .player-info p");
  if (description) {
    description.textContent =
      "تم اختيار هذا العمل من فهرس Internet Archive. بيانات الترخيص المعروضة فحص أولي وليست إثباتاً نهائياً لحقوق العرض؛ راجع صفحة المادة الأصلية وشروط صاحب الحقوق قبل أي استخدام تجاري.";
  }

  const rights = documentRef.querySelector("#watch .player-info .rights");
  if (rights) {
    rights.textContent =
      "المصدر: Internet Archive. لا نعيد استضافة الفيديو. يجب التحقق يدوياً من صفحة المادة والترخيص وحقوق العرض قبل النشر أو الإعلان.";
  }
}
