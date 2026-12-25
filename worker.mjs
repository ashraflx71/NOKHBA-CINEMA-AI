import { isCommerciallyShareableLicense } from "./license-policy.mjs";
import { handleB2MediaRequest } from "./b2-media.mjs";

const CATEGORY_TERMS = {
  all: "",
  documentary: " AND (subject:documentary OR title:documentary)",
  animation: " AND (subject:animation OR subject:cartoon OR title:animation)",
  space: " AND (subject:space OR subject:astronomy OR title:universe)",
  nature: " AND (subject:nature OR subject:wildlife OR title:nature)",
  wildlife: " AND (subject:wildlife OR subject:animals OR subject:zoology OR title:wildlife)",
  ocean: " AND (subject:ocean OR subject:marine OR subject:underwater OR subject:sea OR title:ocean)",
  tuna: " AND (subject:tuna OR subject:fishing OR subject:fisheries OR title:tuna)",
  "true-stories": " AND (subject:biography OR subject:history OR subject:survival OR title:story)",
  survival: " AND (subject:survival OR subject:rescue OR subject:disaster OR title:survival)",
  environment: " AND (subject:environment OR subject:ecology OR subject:climate OR title:environment)",
  history: " AND (subject:history OR subject:archaeology OR subject:historical OR title:history)",
  science: " AND (subject:science OR subject:scientific OR subject:technology OR title:science)",
};

const VIDEO_EXTENSIONS = new Set(["mp4", "m4v", "webm", "mkv", "mov", "avi", "ogv", "mpg", "mpeg", "ts"]);
const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

function json(data, status = 200, maxAge = 60) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...JSON_HEADERS,
      "Cache-Control": "public, max-age=" + maxAge + ", s-maxage=" + maxAge,
    },
  });
}

function cleanText(value, limit = 500) {
  if (typeof value === "string") return value.slice(0, limit);
  if (Array.isArray(value)) return value.filter((part) => typeof part === "string").join(" ").slice(0, limit);
  return "";
}

function durationSeconds(value) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return Math.floor(value);
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (/^\d+(?:\.\d+)?$/.test(raw)) {
    const seconds = Number(raw);
    return seconds > 0 ? Math.floor(seconds) : null;
  }
  const parts = raw.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some(part => !/^\d+(?:\.\d+)?$/.test(part))) return null;
  const numbers = parts.map(Number);
  const seconds = numbers.length === 3
    ? numbers[0] * 3600 + numbers[1] * 60 + numbers[2]
    : numbers[0] * 60 + numbers[1];
  return seconds > 0 ? Math.floor(seconds) : null;
}

function archiveEvidence(metadata, files) {
  const licenseurl = cleanText(metadata.licenseurl, 500);
  const runtime = cleanText(metadata.runtime || metadata.length || metadata.duration, 40);
  const seconds = durationSeconds(metadata.runtime ?? metadata.length ?? metadata.duration);
  const rightsDeclaration = [metadata.usage, metadata.rights, metadata.license]
    .filter(value => typeof value === "string" && value.trim())
    .map(value => value.trim().slice(0, 300))
    .join(" | ");
  const videoFiles = (Array.isArray(files) ? files : []).filter(file => {
    const name = typeof file?.name === "string" ? file.name : "";
    const extension = name.split(".").pop()?.toLowerCase();
    return VIDEO_EXTENSIONS.has(extension) && !/(_thumb|_sample|_preview|\.torrent$)/i.test(name);
  }).slice(0, 10).map(file => ({
    name: cleanText(file.name, 240),
    size: Number(file.size) > 0 ? Number(file.size) : null,
    format: cleanText(file.format, 80),
  }));
  return {
    runtime,
    durationSeconds: seconds,
    licenseurl,
    licenseMetadataEligible: isCommerciallyShareableLicense(licenseurl),
    rightsDeclaration,
    videoFiles,
    videoFileCount: videoFiles.length,
    approvedForPublication: false,
    reviewRequired: true,
  };
}

export function createHandler(fetchImpl = fetch) {
  return async function handleRequest(request, env) {
    const url = new URL(request.url);
    const mediaResponse = await handleB2MediaRequest(request, env, fetchImpl);
    if (mediaResponse) return mediaResponse;
    if (!url.pathname.startsWith("/api/archive/")) return env.ASSETS.fetch(request);
    if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, 0);

    if (url.pathname === "/api/archive/search") {
      const rawQuery = url.searchParams.get("q") || "";
      const queryText = rawQuery.normalize("NFKC")
        .replace(/[^\p{L}\p{N}\s-]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
      if (!queryText) return json({ error: "A search term is required." }, 400, 0);

      const category = url.searchParams.get("category") || "all";
      if (!Object.hasOwn(CATEGORY_TERMS, category)) return json({ error: "Unsupported category." }, 400, 0);

      const upstream = new URL("https://archive.org/advancedsearch.php");
      upstream.searchParams.set("q", "mediatype:movies AND (" + queryText + ")" + CATEGORY_TERMS[category]);
      for (const field of ["identifier", "title", "year", "description"]) upstream.searchParams.append("fl[]", field);
      upstream.searchParams.set("rows", "18");
      upstream.searchParams.set("page", "1");
      upstream.searchParams.set("output", "json");

      try {
        const response = await fetchImpl(upstream.toString(), {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return json({ error: "Archive search is temporarily unavailable." }, 502, 0);
        const data = await response.json();
        const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];
        return json({
          response: {
            docs: docs.slice(0, 18).map((doc) => ({
              identifier: cleanText(doc.identifier, 120),
              title: cleanText(doc.title, 240),
              year: cleanText(doc.year, 20),
              description: cleanText(doc.description, 1200),
            })).filter((doc) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(doc.identifier)),
          },
        }, 200, 60);
      } catch {
        return json({ error: "Archive search could not be completed." }, 502, 0);
      }
    }

    const metadataMatch = url.pathname.match(/^\/api\/archive\/metadata\/([^/]+)$/);
    if (metadataMatch) {
      let identifier;
      try {
        identifier = decodeURIComponent(metadataMatch[1]);
      } catch {
        return json({ error: "Invalid archive identifier." }, 400, 0);
      }
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(identifier)) {
        return json({ error: "Invalid archive identifier." }, 400, 0);
      }

      try {
        const response = await fetchImpl("https://archive.org/metadata/" + encodeURIComponent(identifier), {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return json({ error: "Archive metadata is temporarily unavailable." }, 502, 0);
        const data = await response.json();
        const metadata = data?.metadata || {};
        return json({
          metadata: {
            identifier,
            mediatype: cleanText(metadata.mediatype, 40),
            licenseurl: cleanText(metadata.licenseurl, 500),
            license: cleanText(metadata.license, 500),
            title: cleanText(metadata.title, 240),
            year: cleanText(metadata.year, 20),
            ...archiveEvidence(metadata, data?.files),
          },
        }, 200, 300);
      } catch {
        return json({ error: "Archive metadata could not be loaded." }, 502, 0);
      }
    }

    return json({ error: "Not found." }, 404, 0);
  };
}

export default { fetch: createHandler() };
