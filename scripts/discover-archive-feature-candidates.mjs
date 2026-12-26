import { isCommerciallyShareableLicense } from "../license-policy.mjs";

const API = "https://archive.org";
const VIDEO_EXTENSIONS = new Set(["mp4", "m4v", "webm", "mkv", "mov", "avi", "ogv", "mpg", "mpeg", "ts"]);
const CONTENT_METADATA_FIELDS = ["title", "description", "subject", "keywords", "collection", "genre", "notes", "comment"];

const NON_FILM_FORMAT_PATTERN = /\b(?:interviews?|panel discussions?|forums?|webinars?|podcasts?|lectures?|seminars?|meetings?|conferences?|symposia?|symposiums?|press conferences?|conversations?|town halls?|public hearings?|news broadcasts?|television programs?|full episodes?|megacasts?|library events?|public libraries?|lessons?|classes?|courses?|tutorials?|dars|film festivals?|festival ceremonies?|awards ceremonies?|award shows?|roundtables?|regular sessions?|special sessions?|city councils?|county councils?|school boards?|board meetings?|public meetings?|committee meetings?|planning commissions?|zoning boards?|council meetings?|city commissions?|land trusts?|community walks?|michigan week|community week|heritage week|awareness week|public land law review|wildlife presentations?|research presentations?|town of\b.*\bpresentation|ep\s*#?\d+|episodes?\s*#?\d+|local perspectives|local history lectures?|public library(?=.*[•:])|library\s*[-:•]\s*(?:wildlife|local history|community|events?)|conservation commissions?|selectboards?|select boards?|speaker series|community awareness|wildlife talks?|public information|energy week|full parades?|council mtg|committee mtg|town hall events?)\b|(?:reads:|ندوة|ندوات|مقابلة|مقابلات|حوار|حوارات|مؤتمر|مؤتمرات|محاضرة|محاضرات|جلسة نقاش|اجتماع|جلسة عادية|جلسة خاصة|مجلس بلدي|مجلس محلي|مجلس إدارة|اجتماع لجنة|درس|دروس|شرح دروس|مهرجان(?:ات)?|حفل(?:ات)? توزيع الجوائز)/i;


export function isNonFilmFormatMetadata(metadata = {}) {
  const title = typeof metadata.title === "string" ? metadata.title : "";
  return NON_FILM_FORMAT_PATTERN.test(title);
}
export const DISCOVERY_CATEGORIES = {
  // Broad feature search is deliberately not restricted to documentaries.
  all: { query: '(title:film OR subject:film OR description:"feature film" OR subject:"feature films")' },
  "feature-films": { query: '(title:film OR subject:"feature films" OR description:"feature film" OR genre:drama)' },
  "action-adventure": { query: '((title:action OR title:adventure OR subject:action OR subject:adventure) AND (title:film OR subject:film OR mediatype:movies))' },
  animation: { query: '((subject:animation OR subject:animated OR subject:cartoon OR title:animation OR title:cartoon) AND (title:film OR subject:film OR mediatype:movies))' },
  "arabic-films": { query: '((language:ara OR language:Arabic OR subject:Arabic) AND (title:film OR subject:film OR mediatype:movies))' },
  "family-animation": { query: '((subject:animation OR subject:animated OR subject:cartoon) AND (subject:family OR subject:children OR subject:kids OR title:family))' },
  wildlife: { query: "((subject:documentary OR description:documentary OR title:documentary OR title:wildlife OR description:wildlife OR title:nature OR description:nature) AND (subject:wildlife OR subject:animals OR subject:animal OR subject:zoology OR subject:nature OR subject:mammals OR subject:birds OR subject:predators OR title:wildlife OR description:wildlife))" },
  ocean: { query: "((subject:documentary OR description:documentary OR title:documentary OR title:ocean OR description:ocean OR title:marine OR description:marine OR title:whale OR description:whale OR title:dolphin OR description:dolphin) AND (subject:ocean OR subject:marine OR subject:underwater OR subject:sea OR subject:whales OR subject:whale OR subject:dolphins OR subject:dolphin OR subject:coral OR subject:reef OR subject:deep sea OR title:ocean OR description:ocean OR title:whale OR description:whale OR title:dolphin OR description:dolphin))" },
  "tuna-fisheries": { query: "((subject:documentary OR description:documentary OR title:documentary OR title:tuna OR description:tuna OR title:fishing OR description:fishing) AND (subject:tuna OR subject:fisheries OR subject:fishing OR subject:fishery OR subject:marine OR subject:ocean OR title:tuna OR description:tuna OR title:fishing OR description:fishing))" },
  "true-stories": { query: "((subject:documentary OR description:documentary OR title:documentary) AND (subject:biography OR subject:history OR subject:survival OR title:story OR description:story))" },
  survival: { query: "((subject:documentary OR description:documentary OR title:documentary) AND (subject:survival OR subject:rescue OR subject:disaster OR title:survival OR description:survival))" },
  environment: { query: "((subject:documentary OR description:documentary OR title:documentary) AND (subject:environment OR subject:ecology OR subject:climate OR title:environment OR description:environment))" },
  history: { query: "((subject:documentary OR description:documentary OR title:documentary) AND (subject:history OR subject:archaeology OR subject:historical OR title:history OR description:history))" },
  science: { query: "((subject:documentary OR description:documentary OR title:documentary) AND (subject:science OR subject:scientific OR subject:technology OR title:science OR description:science))" },
  "universe-nature": { query: "((subject:documentary OR description:documentary OR title:documentary OR title:universe OR description:universe OR title:astronomy OR description:astronomy) AND (subject:astronomy OR subject:cosmology OR subject:space OR subject:planet OR subject:stars OR subject:nature OR subject:wildlife OR subject:ecology OR subject:geology OR subject:ocean OR title:cosmos OR description:cosmos))" },
  "agriculture-food": { query: "((subject:documentary OR description:documentary OR title:documentary OR title:agriculture OR description:agriculture OR title:farming OR description:farming) AND (subject:agriculture OR subject:farming OR subject:farms OR subject:livestock OR subject:horticulture OR subject:irrigation OR subject:soil OR subject:food production OR subject:fisheries OR subject:aquaculture))" },
};
const INAPPROPRIATE_CONTENT_PATTERN = /\b(?:porn(?:ography|ographic)?|erotic|sexploitation|xxx)\b|\bsex(?:ual)?\s+(?:film|films|content|scene|scenes)\b|\badult\s+(?:film|films|video|videos)\b|\bnudity\b|\bnude\s+(?:scene|scenes|content)\b|(?:إباحي(?:ة)?|اباحي(?:ة)?|جنسي(?:ة)?\s+(?:فيلم|محتوى|مشاهد)|عري|تعري)/i;

export function isInappropriateContentMetadata(metadata = {}) {
  const searchable = CONTENT_METADATA_FIELDS
    .flatMap(field => {
      const value = metadata[field];
      return Array.isArray(value) ? value : [value];
    })
    .filter(value => typeof value === "string")
    .join(" ");
  return INAPPROPRIATE_CONTENT_PATTERN.test(searchable);
}

export function parseDurationSeconds(value) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value >= 3600 ? Math.floor(value) : null;
  }
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (/^\d+(?:\.\d+)?$/.test(raw)) {
    const seconds = Number(raw);
    return seconds >= 3600 ? Math.floor(seconds) : null;
  }
  const parts = raw.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some(part => !/^\d+(?:\.\d+)?$/.test(part))) return null;
  const numbers = parts.map(Number);
  const seconds = numbers.length === 3
    ? numbers[0] * 3600 + numbers[1] * 60 + numbers[2]
    : numbers[0] * 60 + numbers[1];
  return seconds >= 3600 ? Math.floor(seconds) : null;
}

function pickDuration(metadata) {
  for (const value of [metadata.runtime, metadata.length, metadata.duration]) {
    const parsed = parseDurationSeconds(value);
    if (parsed !== null) return parsed;
  }
  return null;
}

export function assessArchiveMetadata(identifier, data, category = "all") {
  const metadata = data?.metadata ?? {};
  const files = Array.isArray(data?.files) ? data.files : [];
  const durationSeconds = pickDuration(metadata);
  const licenseUrl = typeof metadata.licenseurl === "string" ? metadata.licenseurl : "";
  const rightsDeclaration = [metadata.usage, metadata.rights, metadata.license]
    .filter(value => typeof value === "string" && value.trim())
    .map(value => value.trim().slice(0, 300))
    .join(" | ");
  const licenseEligible = isCommerciallyShareableLicense(licenseUrl);
  const inappropriateContentFlag = isInappropriateContentMetadata(metadata);
  const nonFilmFormatFlag = isNonFilmFormatMetadata(metadata);
  const videoFiles = files.filter(file => {
    const name = typeof file?.name === "string" ? file.name : "";
    const extension = name.split(".").pop()?.toLowerCase();
    return VIDEO_EXTENSIONS.has(extension) && !/(_thumb|_sample|_preview|\.torrent$)/i.test(name);
  });
  const reasons = [];
  if (inappropriateContentFlag) reasons.push("excluded-inappropriate-content-metadata");
  if (nonFilmFormatFlag) reasons.push("excluded-non-film-event-or-talk-format");
  if (!durationSeconds) reasons.push("duration-not-verified-or-under-60-minutes");
  if (!licenseEligible) reasons.push("commercial-license-not-verified");
  if (!videoFiles.length) reasons.push("downloadable-video-file-not-found");
  return {
    identifier,
    category,
    title: typeof metadata.title === "string" ? metadata.title : identifier,
    year: typeof metadata.year === "string" ? metadata.year : "",
    durationSeconds,
    licenseUrl,
    rightsDeclaration,
    licenseEligible,
    inappropriateContentFlag,
    nonFilmFormatFlag,
    contentReviewRequired: true,
    videoFiles: videoFiles.map(file => ({
      name: file.name,
      size: Number(file.size) || null,
      format: typeof file.format === "string" ? file.format : "",
    })),
    evidenceRef: `${API}/details/${encodeURIComponent(identifier)}`,
    status: inappropriateContentFlag ? "excluded-by-content-metadata" : nonFilmFormatFlag ? "excluded-non-film-format" : "candidate-only",
    approvedForPublication: false,
    reasons,
  };
}

async function mapLimit(items, concurrency, mapper) {
  const output = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      output[index] = await mapper(items[index], index);
    }
  });
  await Promise.all(workers);
  return output;
}

const RETRYABLE_HTTP_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504, 507]);

async function archiveJson(url, fetchImpl, sleepImpl = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetchImpl(url, { headers: { Accept: "application/json" } });
      if (response.ok) return await response.json();
      const error = new Error(`Internet Archive returned HTTP ${response.status}`);
      error.status = response.status;
      lastError = error;
      if (!RETRYABLE_HTTP_STATUSES.has(response.status) || attempt === 3) throw error;
      const retryAfter = Number(response.headers?.get?.("retry-after"));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 10000)
        : [1000, 2000, 4000][attempt];
      await sleepImpl(delay);
    } catch (error) {
      lastError = error;
      if (error.status && !RETRYABLE_HTTP_STATUSES.has(error.status)) throw error;
      if (attempt === 3) throw error;
      await sleepImpl([1000, 2000, 4000][attempt]);
    }
  }
  throw lastError ?? new Error("Internet Archive request failed");
}

export async function discoverCandidateReport({ collection = "", category = "all", startPage = 1, pages = 3, rows = 100, fetchImpl = fetch, sleepImpl } = {}) {
  const categoryConfig = DISCOVERY_CATEGORIES[category];
  if (!categoryConfig) throw new Error(`Unsupported discovery category: ${category}`);
  const results = [];
  const scanErrors = [];
  const metadataErrors = [];
  let totalFound = 0;
  let recordsScanned = 0;
  let pagesScanned = 0;
  for (let page = startPage; page < startPage + pages; page += 1) {
    pagesScanned += 1;
    const search = new URL(`${API}/advancedsearch.php`);
    const query = `mediatype:movies AND ${categoryConfig.query}${collection ? ` AND collection:${collection}` : ""}`;
    search.searchParams.set("q", query);
    search.searchParams.append("fl[]", "identifier");
    search.searchParams.set("rows", String(rows));
    search.searchParams.append("sort[]", "identifier asc");
    search.searchParams.set("page", String(page));
    search.searchParams.set("output", "json");
    let searchData;
    try {
      searchData = await archiveJson(search, fetchImpl, sleepImpl);
    } catch (error) {
      scanErrors.push({ page, message: error.message });
      break;
    }
    const found = Number(searchData?.response?.numFound);
    if (Number.isFinite(found) && found >= 0) totalFound = Math.max(totalFound, found);
    const docs = searchData?.response?.docs ?? [];
    const validDocs = docs.filter(doc =>
      typeof doc.identifier === "string" &&
      /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(doc.identifier)
    );
    recordsScanned += validDocs.length;
    const pageResults = await mapLimit(validDocs, 8, async doc => {
      try {
        const metadata = await archiveJson(`${API}/metadata/${encodeURIComponent(doc.identifier)}`, fetchImpl, sleepImpl);
        const candidate = assessArchiveMetadata(doc.identifier, metadata, category);
        // Explicitly flagged sexual/adult metadata is excluded; all remaining titles still need human content review.
        if (candidate.inappropriateContentFlag || candidate.nonFilmFormatFlag) return null;
        return candidate.durationSeconds && candidate.videoFiles.length ? candidate : null;
      } catch (error) {
        // Metadata failures are counted and excluded; they can never be treated as approvals.
        metadataErrors.push({ identifier: doc.identifier, message: error.message });
        return null;
      }
    });
    results.push(...pageResults.filter(Boolean));
    // Archive search may return a short page even when later pages still exist.
    // Stop only when the page is empty, the known result range is exhausted,
    // or the API omitted its total and returned a short page.
    const reachedKnownEnd = Number.isFinite(found) && found >= 0 && page * rows >= found;
    const totalUnavailable = !Number.isFinite(found);
    if (docs.length === 0 || reachedKnownEnd || (totalUnavailable && docs.length < rows)) break;
  }
  return {
    category,
    totalFound,
    recordsScanned,
    pagesScanned,
    candidates: results,
    complete: scanErrors.length === 0 && metadataErrors.length === 0,
    scanErrors,
    metadataErrorCount: metadataErrors.length,
    metadataErrors: metadataErrors.slice(0, 50),
  };
}

export async function discoverCandidates(options = {}) {
  const report = await discoverCandidateReport(options);
  return report.candidates;
}

async function main() {
  const args = process.argv.slice(2);
  const value = (name, fallback) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : fallback;
  };
  const report = await discoverCandidateReport({
    collection: value("--collection", ""),
    category: value("--category", "all"),
    startPage: Math.max(1, Number(value("--start-page", "1")) || 1),
    pages: Math.max(1, Math.min(20, Number(value("--pages", "3")) || 3)),
    rows: Math.max(1, Math.min(100, Number(value("--rows", "100")) || 100)),
  });
  const candidates = report.candidates;
  process.stdout.write(`${JSON.stringify({ generatedAt: new Date().toISOString(), source: API, startPage: Math.max(1, Number(value("--start-page", "1")) || 1), pages: Math.max(1, Math.min(20, Number(value("--pages", "3")) || 3)), rows: Math.max(1, Math.min(100, Number(value("--rows", "100")) || 100)), rule: "category-specific Archive search + 60+ minutes + downloadable video file; explicit sexual/adult metadata excluded; all remaining content and rights require human review",
    category: value("--category", "all"),
    archiveTotalFound: report.totalFound,
    scanComplete: report.complete,
    scanErrors: report.scanErrors,
    metadataErrorCount: report.metadataErrorCount,
    metadataErrors: report.metadataErrors,
    recordsInspected: report.recordsScanned,
    pagesScanned: report.pagesScanned,
    candidateCount: candidates.length, commerciallyLicensedMetadataCount: candidates.filter(item => item.licenseEligible).length, rightsDeclarationCount: candidates.filter(item => item.rightsDeclaration).length, candidates }, null, 2)}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(error => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
