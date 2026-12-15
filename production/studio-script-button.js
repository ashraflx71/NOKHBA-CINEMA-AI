"use strict";

(() => {
  const button = document.getElementById("createScriptButton");
  if (!button) return;

  button.addEventListener("click", () => {
    const title = document.getElementById("videoTitle")?.value?.trim() || "";
    const topic = document.getElementById("videoTopic")?.value?.trim() || "";
    const output = document.getElementById("scriptOutput");

    if (!title || !topic) {
      alert("يرجى كتابة عنوان الفيديو وفكرته أولاً.");
      return;
    }
    if (!output) {
      alert("تعذر العثور على مساحة عرض السيناريو. أعد تحميل الصفحة وحاول مرة أخرى.");
      return;
    }

    try {
      if (typeof window.createScript === "function") {
        window.createScript();
        if (output.textContent.trim() && !output.textContent.includes("سيظهر السيناريو هنا")) return;
      }
    } catch (error) {
      console.error("NOKHBA script generator failed; using safe local fallback.", error);
    }

    const durationText = document.getElementById("videoDuration")?.value || "30 ثانية";
    const duration = Math.max(1, Number.parseInt(durationText, 10) || 30);
    const type = document.getElementById("videoType")?.selectedOptions?.[0]?.textContent || "فيلم وثائقي";
    const ratio = document.getElementById("videoRatio")?.value || "9:16";
    const style = document.getElementById("videoStyle")?.value || "سينمائي واقعي";
    const language = document.getElementById("videoLanguage")?.value || "العربية الفصحى";
    const labels = ["الافتتاح وجذب الانتباه", "عرض الفكرة وتفاصيلها", "الفكرة الرئيسية والرسالة", "الخاتمة"];
    const boundaries = [0, Math.round(duration * .2), Math.round(duration * .65), Math.round(duration * .9), duration];
    const time = seconds => {
      const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
      const ss = String(seconds % 60).padStart(2, "0");
      return mm + ":" + ss;
    };
    const scenes = labels.map((label, index) => {
      const start = boundaries[index];
      const end = Math.max(start + 1, boundaries[index + 1]);
      return [
        "المشهد " + (index + 1) + ": " + label,
        "الزمن: " + time(start) + " - " + time(Math.min(end, duration)),
        "الصورة: لقطة سينمائية تخدم الفكرة دون إضافة تفاصيل غير مثبتة.",
        "التعليق: " + (index === 0 ? "مقدمة عن " : index === 3 ? "خلاصة موجزة حول " : "توضيح جانب من ") + topic
      ].join("\n");
    }).join("\n\n");

    output.textContent = [
      "NOKHBA CINEMA — مخطط سيناريو محلي",
      "العنوان: " + title,
      "الفكرة الأصلية: " + topic,
      "النوع: " + type,
      "المدة: " + durationText,
      "الأبعاد: " + ratio,
      "الأسلوب: " + style,
      "لغة التعليق: " + language,
      "",
      scenes,
      "",
      "ملاحظة: هذا مخطط أولي محلي، وليس نصاً مولداً بالذكاء الاصطناعي أو فيديو نهائياً. راجع المعلومات والحقوق قبل النشر."
    ].join("\n");
    output.scrollIntoView({ behavior: "smooth", block: "center" });
  });
})();
