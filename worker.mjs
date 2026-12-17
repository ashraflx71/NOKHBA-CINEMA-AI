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

async function serveSelfHostedFilm(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { Allow: "GET, HEAD" },
    });
  }

  const bucket = env?.MEDIA_BUCKET;
  if (!bucket) {
    return new Response("NOKHBA media storage is not configured yet.", {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const key = "tears-of-steel/tears-of-steel-1080p.webm";
  if (request.method === "HEAD") {
    const object = await bucket.head(key);
    if (!object) return new Response("Not Found", { status: 404 });
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("Content-Type", "video/webm");
    headers.set("Content-Length", String(object.size));
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "public, max-age=86400");
    headers.set("X-Content-Type-Options", "nosniff");
    if (object.httpEtag) headers.set("ETag", object.httpEtag);
    return new Response(null, { status: 200, headers });
  }

  let object;
  try {
    object = await bucket.get(key, {
      range: request.headers.has("If-Range") ? undefined : request.headers,
    });
  } catch (error) {
    if (error instanceof Error && error.message.endsWith("(10039)")) {
      const metadata = await bucket.head(key);
      if (!metadata) return new Response("Not Found", { status: 404 });
      return new Response("Range Not Satisfiable", {
        status: 416,
        headers: { "Content-Range": "bytes */" + metadata.size },
      });
    }
    throw error;
  }

  if (!object) return new Response("Not Found", { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Content-Type", "video/webm");
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "public, max-age=86400");
  headers.set("X-Content-Type-Options", "nosniff");
  if (object.httpEtag) headers.set("ETag", object.httpEtag);

  const range = object.range;
  if (
    range &&
    typeof range.offset === "number" &&
    typeof range.length === "number" &&
    range.length > 0 &&
    range.length < object.size
  ) {
    const end = range.offset + range.length - 1;
    headers.set("Content-Range", "bytes " + range.offset + "-" + end + "/" + object.size);
    headers.set("Content-Length", String(range.length));
    return new Response(object.body, { status: 206, headers });
  }

  headers.set("Content-Length", String(object.size));
  return new Response(object.body, { status: 200, headers });
}

export function createHandler(fetchImpl = fetch) {
  return async function handleRequest(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/media/tears-of-steel-1080p.webm") {
      return serveSelfHostedFilm(request, env);
    }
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
