const SPRING_SELECTION = Object.freeze({
  provider: "commons",
  identifier: "Spring_-_Blender_Open_Movie.webm",
  title: "Spring",
  license: "https://creativecommons.org/licenses/by/4.0/"
});

function makeElement(documentRef, tag, className, text) {
  const element = documentRef.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function initFamilyFilmsSection({
  documentRef = globalThis.document,
  storage,
  navigate = url => globalThis.location.assign(url)
} = {}) {
  if (!documentRef || !documentRef.querySelector(".action-stills")) return null;
  if (documentRef.querySelector("[data-nokhba-family-films]")) return null;

  const playerPanel = documentRef.querySelector("#playerTitle")?.closest(".panel");
  if (!playerPanel || !playerPanel.parentNode) return null;

  const section = makeElement(documentRef, "section", "panel");
  section.dataset.nokhbaFamilyFilms = "true";
  section.setAttribute("aria-labelledby", "family-films-title");

  const heading = makeElement(documentRef, "h2", "", "أفلام مناسبة للعائلات");
  heading.id = "family-films-title";
  section.appendChild(heading);

  section.appendChild(makeElement(
    documentRef,
    "p",
    "status",
    "نضيف الأعمال بعد مراجعة محتواها ومصدرها وحقوق عرضها. نبدأ بعنوان موثّق من Blender Studio."
  ));

  const grid = makeElement(documentRef, "div", "results");
  const card = makeElement(documentRef, "article", "item");
  const image = makeElement(documentRef, "img");
  image.src = "https://studio.blender.org/files/public/thumbnail/ea/65/ea65feaacf95911f39844e2ea97e68b5_m.webp";
  image.alt = "مشهد من فيلم Spring: فتاة راعية وكلبها في غابة جبلية";
  image.loading = "lazy";
  image.decoding = "async";
  Object.assign(image.style, {
    width: "100%",
    aspectRatio: "16 / 9",
    objectFit: "cover",
    borderRadius: "7px"
  });
  card.appendChild(image);
  card.appendChild(makeElement(documentRef, "h3", "", "Spring — الربيع"));
  card.appendChild(makeElement(
    documentRef,
    "p",
    "",
    "فيلم رسوم متحركة خيالي قصير عن فتاة راعية وكلبها يواجهان أرواحاً أسطورية لتستمر دورة الحياة. المدة 7:44 دقائق، بلا حوار. تصنيف Blender الرسمي PG ومناسب لمن هم بعمر 6 سنوات فأكثر؛ قد يتضمن أجواء غامضة وتوتراً خفيفاً."
  ));
  card.appendChild(makeElement(
    documentRef,
    "small",
    "",
    "الترخيص: Creative Commons CC BY 4.0 — © Blender Foundation | cloud.blender.org/spring"
  ));

  const watchButton = makeElement(documentRef, "button", "btn", "شاهده على شاشة نخبة الرئيسية");
  watchButton.type = "button";
  watchButton.addEventListener("click", () => {
    let activeStorage = storage;
    if (!activeStorage) {
      try {
        activeStorage = globalThis.localStorage;
      } catch {
        section.querySelector("[data-family-status]").textContent = "تعذر الوصول إلى التخزين الآمن في المتصفح.";
        return;
      }
    }
    try {
      activeStorage.setItem("nokhbaCinemaHomeSelection", JSON.stringify(SPRING_SELECTION));
      navigate("./index.html#watch");
    } catch {
      section.querySelector("[data-family-status]").textContent = "تعذر حفظ اختيار الفيلم. تحقق من إعدادات المتصفح ثم حاول مرة أخرى.";
    }
  });
  card.appendChild(watchButton);

  const links = makeElement(documentRef, "p", "status");
  const official = makeElement(documentRef, "a", "", "المشاهدة الرسمية على قناة Blender Studio");
  official.href = "https://www.youtube.com/watch?v=WhWc3b3KhnY";
  official.target = "_blank";
  official.rel = "noopener noreferrer";
  const commons = makeElement(documentRef, "a", "", "ملف الفيلم وترخيصه على Wikimedia Commons");
  commons.href = "https://commons.wikimedia.org/wiki/File:Spring_-_Blender_Open_Movie.webm";
  commons.target = "_blank";
  commons.rel = "noopener noreferrer";
  links.append(official, documentRef.createTextNode(" · "), commons);
  card.appendChild(links);

  const status = makeElement(documentRef, "p", "status");
  status.dataset.familyStatus = "true";
  status.setAttribute("aria-live", "polite");
  card.appendChild(status);

  grid.appendChild(card);
  section.appendChild(grid);
  playerPanel.parentNode.insertBefore(section, playerPanel);
  return section;
}
