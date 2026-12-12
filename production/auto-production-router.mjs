const ROUTES = [
  { contentType: "advertisement", keywords: ["إعلان","اعلان","تسويق","منتج","خدمة","عرض خاص","خصم","brand","product","sale","discount","campaign","advert","commercial","promote"] },
  { contentType: "cartoon", keywords: ["كرتون","رسوم متحركة","انيميشن","أنيميشن","شخصية كرتونية","أطفال","animation","cartoon","animated","kids","children","character"] },
  { contentType: "documentary", keywords: ["وثائقي","وثائقية","تاريخ","تاريخي","طبيعة","علمي","بحث","حقائق","رحلة","documentary","history","historical","nature","science","investigation","facts","real story"] },
  { contentType: "islamic-education", keywords: ["إسلامي","اسلامي","القرآن","قرآن","حديث","السيرة","النبي","دعاء","أذكار","مسجد","فقه","islamic","quran","hadith","prophet","dua","mosque","seerah","faith"] }
];

const DEFAULTS = {
  advertisement: { targetDurationSeconds: 30, aspectRatio: "9:16" },
  cartoon: { targetDurationSeconds: 60, aspectRatio: "16:9" },
  documentary: { targetDurationSeconds: 60, aspectRatio: "16:9" },
  "islamic-education": { targetDurationSeconds: 60, aspectRatio: "16:9" }
};

function normalize(value) {
  return value.normalize("NFKC").toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}:]+/gu, " ").trim();
}

function matchesKeyword(idea, keyword) {
  if (/[a-z]/i.test(keyword)) return (" " + idea + " ").includes(" " + keyword + " ");
  return idea.includes(keyword);
}

/** Deterministic, offline first-pass router. It never calls an AI provider. */
export function classifyProductionIdea(idea) {
  if (typeof idea !== "string" || !idea.trim() || idea.length > 6000) {
    throw new TypeError("Idea must be a non-empty string up to 6000 characters.");
  }
  const normalized = normalize(idea);
  const ranked = ROUTES.map(route => {
    let score = 0;
    for (const keyword of route.keywords) {
      const term = normalize(keyword);
      if (term && matchesKeyword(normalized, term)) score += term.includes(" ") ? 3 : 2;
    }
    return { contentType: route.contentType, score };
  }).sort((a,b) => b.score - a.score || a.contentType.localeCompare(b.contentType));
  const first = ranked[0], second = ranked[1];
  const clearWinner = first.score >= 2 && first.score - second.score >= 2;
  const locale = /[\u0600-\u06FF]/.test(idea) ? "ar" : "en";
  const contentType = clearWinner ? first.contentType : null;
  return {
    contentType,
    confidence: clearWinner ? Math.min(0.99, 0.55 + first.score * 0.06 + (first.score-second.score) * 0.03) : 0,
    requiresClarification: !clearWinner,
    reason: clearWinner ? "keyword_signal" : "ambiguous_or_insufficient_signal",
    locale,
    defaults: contentType ? { ...DEFAULTS[contentType], narration: true, captions: true }
      : { targetDurationSeconds: 60, aspectRatio: "16:9", narration: true, captions: true },
    rankedCandidates: ranked.map(({contentType,score})=>({contentType,score}))
  };
}

export function createAutomaticProductionPlan(idea) {
  const classification = classifyProductionIdea(idea);
  return {
    status: classification.requiresClarification ? "needs_clarification" : "draft",
    brief: idea.trim(),
    classification,
    production: classification.contentType
      ? { ...classification.defaults, contentType: classification.contentType } : null,
    providerCallsEnabled: false,
    mediaGenerated: false
  };
}
