const CATEGORY_TERMS = {
  all: "",
  action: " AND (subject:action OR subject:adventure OR subject:science fiction OR title:adventure)",
  documentary: " AND (subject:documentary OR title:documentary)",
  animation: " AND (subject:animation OR subject:cartoon OR title:animation)",
  space: " AND (subject:space OR subject:astronomy OR title:universe)",
  historical: " AND (subject:history OR subject:historical OR subject:heritage)",
  nature: " AND (subject:nature OR subject:wildlife OR title:nature)",
};

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

const BLENDER_FILMS = [
  {
    id: "tears-of-steel",
    title: "Tears of Steel",
    year: "2012",
    category: "action",
    description: "Open short science-fiction film combining live action and computer graphics.",
    url: "https://studio.blender.org/projects/tears-of-steel/",
    rightsUrl: "https://mango.blender.org/about/",
    declaredLicense: "CC BY 3.0",
  },
  {
    id: "spring",
    title: "Spring",
    year: "2019",
    category: "animation",
    description: "Animated fantasy short about a shepherd girl, her dog and ancient spirits.",
    url: "https://studio.blender.org/projects/spring/",
    rightsUrl: "https://studio.blender.org/projects/spring/pages/about/",
    declaredLicense: "CC BY 4.0",
  },
];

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

function cleanQuery(value) {
  return (typeof value === "string" ? value : "")
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

function blenderSearch(query, category) {
  const needle = query.toLocaleLowerCase();
  return BLENDER_FILMS.filter((film) =>
    (category === "all" || category === film.category || (category === "action" && film.category === "action")) &&
    (!needle || (film.title + " " + film.description).toLocaleLowerCase().includes(needle))
  ).map((film) => ({
    id: film.id,
    source: "blender",
    title: film.title,
    year: film.year,
    description: film.description,
    url: film.url,
    rightsUrl: film.rightsUrl,
    declaredLicense: film.declaredLicense,
    rightsStatus: "review_required",
    downloadAllowed: false,
  }));
}

export function createHandler(fetchImpl = fetch) {
  return async function handleRequest(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/archive/") && !url.pathname.startsWith("/api/catalog/")) return env.ASSETS.fetch(request);
    if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, 0);

    if (url.pathname === "/api/catalog/search") {
      const query = cleanQuery(url.searchParams.get("q"));
      if (!query) return json({ error: "A search term is required." }, 400, 0);
      const source = url.searchParams.get("source") || "archive";
      const category = url.searchParams.get("category") || "all";
      if (!Object.hasOwn(CATEGORY_TERMS, category) || !["archive", "loc", "blender"].includes(source)) {
        return json({ error: "Unsupported source or category." }, 400, 0);
      }

      if (source === "blender") {
        return json({ source, items: blenderSearch(query, category), rightsPolicy: "All entries require item-level rights review; no files are downloaded." }, 200, 300);
      }

      try {
        let endpoint;
        if (source === "archive") {
          endpoint = new URL("https://archive.org/advancedsearch.php");
          endpoint.searchParams.set("q", "mediatype:movies AND (" + query + ")" + CATEGORY_TERMS[category]);
          for (const field of ["identifier", "title", "year", "description", "licenseurl"]) endpoint.searchParams.append("fl[]", field);
          endpoint.searchParams.set("rows", "18");
          endpoint.searchParams.set("page", "1");
          endpoint.searchParams.set("output", "json");
        } else {
          endpoint = new URL("https://www.loc.gov/collections/national-screening-room/");
          endpoint.searchParams.set("fo", "json");
          const locCategoryTerms = { action: "action adventure", documentary: "documentary", animation: "animation cartoon", space: "space astronomy universe", historical: "history heritage", nature: "nature wildlife" };
          endpoint.searchParams.set("q", [query, locCategoryTerms[category] || ""].filter(Boolean).join(" "));
          endpoint.searchParams.set("c", "18");
        }
        const response = await fetchImpl(endpoint.toString(), {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return json({ error: "Catalog source is temporarily unavailable." }, 502, 0);
        const data = await response.json();

        if (source === "archive") {
          const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];
          const items = docs.slice(0, 18).map((doc) => ({
            id: cleanText(doc.identifier, 120),
            source,
            title: cleanText(doc.title, 240),
            year: cleanText(doc.year, 20),
            description: cleanText(doc.description, 1200),
            url: "https://archive.org/details/" + encodeURIComponent(cleanText(doc.identifier, 120)),
            rightsUrl: cleanText(doc.licenseurl, 500),
            declaredLicense: cleanText(doc.licenseurl, 500),
            rightsStatus: "review_required",
            downloadAllowed: false,
          })).filter((item) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(item.id));
          return json({ source, items, rightsPolicy: "Internet Archive license metadata may be uploader-supplied; independently verify each item before reuse." }, 200, 60);
        }

        const results = Array.isArray(data?.results) ? data.results : [];
        const items = results.slice(0, 18).map((item) => ({
          id: cleanText(item.id, 500),
          source,
          title: cleanText(item.title, 240),
          year: cleanText(item.date, 40),
          description: cleanText(item.description, 1200),
          url: cleanText(item.url, 1000),
          rightsUrl: cleanText(item.rights, 1000),
          declaredLicense: "",
          rightsStatus: "review_required",
          downloadAllowed: false,
        })).filter((item) => item.url.startsWith("https://www.loc.gov/"));
        return json({ source, items, rightsPolicy: "Library of Congress access is not a blanket reuse license; check item-specific rights and donor restrictions." }, 200, 60);
      } catch {
        return json({ error: "Catalog search could not be completed." }, 502, 0);
      }
    }

    if (url.pathname === "/api/archive/search") {
      const queryText = cleanQuery(url.searchParams.get("q"));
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
