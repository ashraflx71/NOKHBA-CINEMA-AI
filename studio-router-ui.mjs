import { classifyProductionIdea } from "./auto-production-router.mjs";

const ideaField = document.getElementById("videoTopic");
const typeField = document.getElementById("videoType");
const durationField = document.getElementById("videoDuration");
const ratioField = document.getElementById("videoRatio");
const classifyButton = document.getElementById("classifyIdeaButton");
const classificationStatus = document.getElementById("classificationStatus");

const typeLabels = {
  advertisement: "إعلان تجاري",
  cartoon: "رسوم متحركة",
  documentary: "فيلم وثائقي",
  "islamic-education": "تعليم إسلامي"
};

if (ideaField && typeField && durationField && ratioField && classifyButton && classificationStatus) {
  classifyButton.addEventListener("click", () => {
    const idea = ideaField.value.trim();
    if (!idea) {
      classificationStatus.textContent = "اكتب فكرة الفيديو أولاً حتى نتمكن من اقتراح نوع الإنتاج.";
      classificationStatus.dataset.state = "error";
      ideaField.focus();
      return;
    }

    try {
      const result = classifyProductionIdea(idea);
      if (result.requiresClarification || !result.contentType) {
        classificationStatus.textContent =
          "الفكرة غير واضحة بما يكفي لتحديد النوع بأمان. أضف تفاصيل مثل: إعلان لمنتج، قصة كرتونية للأطفال، موضوع تاريخي، أو درس عن القرآن.";
        classificationStatus.dataset.state = "error";
        return;
      }

      typeField.value = result.contentType;
      durationField.value = result.defaults.targetDurationSeconds + " ثانية";
      ratioField.value = result.defaults.aspectRatio;
      classificationStatus.textContent =
        "اقتراح التصنيف: " + typeLabels[result.contentType] +
        ". المدة والأبعاد اقتراحات قابلة للتعديل. هذه خطوة تنظيمية محلية فقط؛ لم يتم الاتصال بمزود ذكاء اصطناعي ولم يتم إنشاء صور أو فيديو.";
      classificationStatus.dataset.state = "success";
    } catch {
      classificationStatus.textContent = "تعذر تصنيف الفكرة. راجع النص وحاول مرة أخرى.";
      classificationStatus.dataset.state = "error";
    }
  });
}
