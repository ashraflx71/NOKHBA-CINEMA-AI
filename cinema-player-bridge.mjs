import { isCommerciallyShareableLicense } from "./license-policy.mjs";

const ARCHIVE_IDENTIFIER_PATTERN = /^[a-zA-Z0-9._-]{1,120}$/;
const SPRING_LICENSE = "https://creativecommons.org/licenses/by/4.0/";
const COMMONS_FILMS = Object.freeze({
  "Spring_-_Blender_Open_Movie.webm": Object.freeze({
    embedUrl: "https://commons.wikimedia.org/wiki/File:Spring_-_Blender_Open_Movie.webm?embedplayer=yes",
    license: SPRING_LICENSE,
    title: "Spring"
  })
});

export function getArchiveEmbedUrl(selection) {
  if (!selection || typeof selection !== "object") return null;
  const identifier = selection.identifier;
  if (typeof identifier !== "string" || !ARCHIVE_IDENTIFIER_PATTERN.test(identifier)) return null;
  if (!isCommerciallyShareableLicense(selection.license)) return null;
  return "https://archive.org/embed/" + encodeURIComponent(identifier);
}

export function getCinemaEmbedUrl(selection) {
  if (!selection || typeof selection !== "object") return null;

  if (selection.provider === "commons") {
    const film = COMMONS_FILMS[selection.identifier];
    if (!film || selection.license !== film.license) return null;
    if (!isCommerciallyShareableLicense(film.license)) return null;
    return film.embedUrl;
  }

  if (selection.provider && selection.provider !== "archive") return null;
  return getArchiveEmbedUrl(selection);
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
  const embedUrl = getCinemaEmbedUrl(selection);
  if (!embedUrl) return;

  const isCommons = selection.provider === "commons";
  const title = typeof selection.title === "string"
    ? selection.title.slice(0, 180)
    : selection.identifier;
  const sourceName = isCommons ? "Wikimedia Commons" : "Internet Archive";

  iframe.src = embedUrl;
  iframe.title = "مشغّل نخبة — " + title;

  const heading = documentRef.querySelector("#watch .player-info h3");
  if (heading) heading.textContent = title;

  const description = documentRef.querySelector("#watch .player-info p");
  if (description) {
    description.textContent = isCommons
      ? "فيلم Spring القصير من Blender Foundation. تصنيف الناشر PG ومناسب لمن هم بعمر 6 سنوات فأكثر؛ لا توجد حوارات. راجع الأسرة المحتوى بنفسها."
      : "تم اختيار هذا العمل من فهرس Internet Archive. بيانات الترخيص المعروضة فحص أولي وليست إثباتاً نهائياً لحقوق العرض؛ راجع صفحة المادة الأصلية وشروط صاحب الحقوق قبل أي استخدام تجاري.";
  }

  const rights = documentRef.querySelector("#watch .player-info .rights");
  if (rights) {
    rights.textContent = isCommons
      ? "المصدر: Wikimedia Commons. © Blender Foundation | cloud.blender.org/spring — CC BY 4.0. يجب إبقاء نسب العمل ورابط الترخيص."
      : "المصدر: " + sourceName + ". لا نعيد استضافة الفيديو. يجب التحقق يدوياً من صفحة المادة والترخيص وحقوق العرض قبل النشر أو الإعلان.";
  }
}
