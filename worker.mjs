const CATEGORY_TERMS = {
  all: "",
  documentary: " AND (subject:documentary OR title:documentary)",
  animation: " AND (subject:animation OR subject:cartoon OR title:animation)",
  space: " AND (subject:space OR subject:astronomy OR title:universe)",
  nature: " AND (subject:nature OR subject:wildlife OR title:nature)",
};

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


const VIDEO_ASSET_PATH = "/Sintel_webm_extract.webm";

async function serveVideoAsset(request, env) {
  const method = request.method === "HEAD" ? "HEAD" : "GET";
  const assetRequest = new Request(request.url, { method });
  const asset = await env.ASSETS.fetch(assetRequest);
  if (method === "HEAD" || !request.headers.has("Range") || !asset.ok) return asset;

  const bytes = new Uint8Array(await asset.arrayBuffer());
  const size = bytes.byteLength;
  const range = request.headers.get("Range") || "";
  const match = /^bytes=(\\d*)-(\\d*)$/.exec(range);
  const headers = new Headers(asset.headers);
  headers.set("Accept-Ranges", "bytes");

  if (!match || (!match[1] && !match[2])) {
    headers.set("Content-Range", "bytes */" + size);
    headers.set("Content-Length", "0");
    return new Response(null, { status: 416, headers });
  }

  let start;
  let end;
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      headers.set("Content-Range", "bytes */" + size);
      headers.set("Content-Length", "0");
      return new Response(null, { status: 416, headers });
    }
    start = Math.max(0, size - suffixLength);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : size - 1;
  }

  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || end < start) {
    headers.set("Content-Range", "bytes */" + size);
    headers.set("Content-Length", "0");
    return new Response(null, { status: 416, headers });
  }

  end = Math.min(end, size - 1);
  const body = bytes.slice(start, end + 1);
  headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  headers.set("Content-Length", String(body.byteLength));
  return new Response(body, { status: 206, headers });
}

export function createHandler(fetchImpl = fetch) {
  return async function handleRequest(request, env) {
    const url = new URL(request.url);
    if (url.pathname === VIDEO_ASSET_PATH && ["GET", "HEAD"].includes(request.method)) return serveVideoAsset(request, env);\n    if (url.pathname.startsWith("/media/")) return env.ASSETS.fetch(request);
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
