const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const encoder = new TextEncoder();

function hex(bytes) {
  return [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

async function sha256(value) {
  return hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

async function hmac(key, value) {
  const imported = await crypto.subtle.importKey(
    "raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", imported, encoder.encode(value)));
}

function safeObjectKey(value) {
  return typeof value === "string"
    && value.length <= 1024
    && !value.startsWith("/")
    && !value.includes("\\")
    && value.split("/").every((part) => part && part !== "." && part !== ".." && /^[A-Za-z0-9._-]+$/.test(part));
}

function safeMediaPath(value) {
  return typeof value === "string"
    && /^\/media\/[A-Za-z0-9._/-]+$/.test(value)
    && !value.split("/").includes("..");
}

function territoryAllowsRequest(territory, country) {
  if (typeof territory !== "string" || typeof country !== "string" || !/^[A-Z]{2}$/.test(country)) {
    return false;
  }
  const allowed = territory.split(/[,;|]/).map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  if (allowed.some((entry) => ["worldwide", "world wide", "global", "all territories"].includes(entry))) {
    return true;
  }
  const countryNames = { EG: "egypt", SA: "saudi arabia", AE: "united arab emirates", US: "united states", GB: "united kingdom" };
  const aliases = [country.toLowerCase(), countryNames[country]].filter(Boolean);
  return allowed.some((entry) => aliases.includes(entry));
}

function approvedMediaItem(item, pathname) {
  const rights = item?.rights;
  return !!item
    && typeof item.id === "string"
    && /^[A-Za-z0-9-]{1,80}$/.test(item.id)
    && item.mediaPath === pathname
    && safeMediaPath(item.mediaPath)
    && safeObjectKey(item.storageKey)
    && rights?.status === "approved"
    && typeof rights.basis === "string" && rights.basis.trim().length > 0
    && typeof rights.reviewedAt === "string" && !Number.isNaN(Date.parse(rights.reviewedAt))
    && typeof rights.evidenceRef === "string" && rights.evidenceRef.trim().length > 0
    && typeof rights.territory === "string" && rights.territory.trim().length > 0
    && rights.commercialUse === true
    && typeof item.sourceRef === "string" && item.sourceRef.trim().length > 0
    && typeof rights.audioEvidenceRef === "string" && rights.audioEvidenceRef.trim().length > 0
    && typeof rights.musicEvidenceRef === "string" && rights.musicEvidenceRef.trim().length > 0
    && typeof rights.posterEvidenceRef === "string" && rights.posterEvidenceRef.trim().length > 0
    && (item.category !== "action-films" || (
      rights.adaptationsAllowed === true
      && item.subtitleLanguage === "ar"
      && item.subtitleStatus === "reviewed"
      && safeMediaPath(item.subtitlePath)
      && /\.vtt$/i.test(item.subtitlePath)
      && typeof rights.subtitleEvidenceRef === "string"
      && rights.subtitleEvidenceRef.trim().length > 0
    ))
    && (!item.subtitlePath || (
      typeof rights.subtitleEvidenceRef === "string"
      && rights.subtitleEvidenceRef.trim().length > 0
    ));
}

function getB2Config(env) {
  const { B2_ENDPOINT, B2_BUCKET, B2_KEY_ID, B2_APPLICATION_KEY } = env || {};
  if (![B2_ENDPOINT, B2_BUCKET, B2_KEY_ID, B2_APPLICATION_KEY].every(
    (value) => typeof value === "string" && value.length > 0
  )) return null;

  let endpoint;
  try {
    endpoint = new URL(B2_ENDPOINT);
  } catch {
    return null;
  }
  const regionMatch = endpoint.hostname.match(/^s3[.-]([a-z0-9-]+)\.backblazeb2\.com$/);
  if (endpoint.protocol !== "https:" || !regionMatch || endpoint.port || endpoint.username
      || endpoint.password || endpoint.pathname !== "/" || endpoint.search || endpoint.hash
      || !/^[a-z0-9][a-z0-9.-]{4,61}[a-z0-9]$/.test(B2_BUCKET)
      || B2_KEY_ID.length > 128 || B2_APPLICATION_KEY.length > 256) return null;

  return {
    endpoint,
    region: regionMatch[1],
    bucket: B2_BUCKET,
    keyId: B2_KEY_ID,
    applicationKey: B2_APPLICATION_KEY,
  };
}

async function signedObjectRequest(config, objectKey, method, range) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const canonicalUri = "/" + encodeURIComponent(config.bucket) + "/" +
    objectKey.split("/").map(encodeURIComponent).join("/");
  const url = new URL(config.endpoint.origin + canonicalUri);
  const canonicalHeaders = "host:" + url.host + "\n"
    + "x-amz-content-sha256:" + EMPTY_SHA256 + "\n"
    + "x-amz-date:" + amzDate + "\n";
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  // canonicalHeaders already ends with a newline; concatenate SignedHeaders directly
  // so the canonical request contains no extra blank line before SignedHeaders.
  const canonicalRequest = [
    method, canonicalUri, "", canonicalHeaders + signedHeaders, EMPTY_SHA256
  ].join("\n");
  const scope = dateStamp + "/" + config.region + "/s3/aws4_request";
  const stringToSign = [
    "AWS4-HMAC-SHA256", amzDate, scope, await sha256(canonicalRequest)
  ].join("\n");

  const dateKey = await hmac(encoder.encode("AWS4" + config.applicationKey), dateStamp);
  const regionKey = await hmac(dateKey, config.region);
  const serviceKey = await hmac(regionKey, "s3");
  const signingKey = await hmac(serviceKey, "aws4_request");
  const signature = hex(await crypto.subtle.sign(
    "HMAC",
    await crypto.subtle.importKey("raw", signingKey, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]),
    encoder.encode(stringToSign)
  ));

  const headers = new Headers({
    "Authorization": "AWS4-HMAC-SHA256 Credential=" + config.keyId + "/" + scope
      + ", SignedHeaders=" + signedHeaders + ", Signature=" + signature,
    "x-amz-date": amzDate,
    "x-amz-content-sha256": EMPTY_SHA256,
  });
  if (range) headers.set("Range", range);
  return { url: url.toString(), init: { method, headers, redirect: "manual", signal: AbortSignal.timeout(15000) } };
}

function responseHeaders(upstream) {
  const headers = new Headers({
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=300",
    "Accept-Ranges": "bytes",
  });
  for (const name of ["Content-Type", "Content-Length", "Content-Range", "ETag", "Last-Modified"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
}

export async function handleB2MediaRequest(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/media/")) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed.", { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  const config = getB2Config(env);
  if (!config) return null;

  const range = request.headers.get("Range");
  if (range && (!/^bytes=(?:\d+-\d*|-\d+)$/.test(range) || range.length > 80)) {
    return new Response("Invalid byte range.", {
      status: 416,
      headers: { "Content-Range": "bytes */*", "Accept-Ranges": "bytes" },
    });
  }

  let catalogResponse;
  try {
    catalogResponse = await env.ASSETS.fetch(new Request(new URL("/library/catalog.json", url.origin)));
  } catch {
    return new Response("Media catalogue unavailable.", { status: 503 });
  }
  if (!catalogResponse.ok) return new Response("Media catalogue unavailable.", { status: 503 });

  let catalog;
  try {
    catalog = await catalogResponse.json();
  } catch {
    return new Response("Media catalogue invalid.", { status: 503 });
  }
  const item = Array.isArray(catalog?.items)
    ? catalog.items.find((candidate) => candidate?.mediaPath === url.pathname)
    : null;
  // Keep posters, subtitles, and locally hosted media on the static-assets path.
  if (!item || !item.storageKey) return null;
  if (!approvedMediaItem(item, url.pathname)) {
    return new Response("Media is not approved for playback.", {
      status: 404,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  }
  if (!territoryAllowsRequest(item.rights.territory, request.cf?.country)) {
    return new Response("Media is not licensed for this territory.", {
      status: 403,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  }

  try {
    const signed = await signedObjectRequest(config, item.storageKey, request.method, range);
    const upstream = await fetchImpl(signed.url, signed.init);
    if (upstream.status === 301 || upstream.status === 302 || upstream.status === 303
        || upstream.status === 307 || upstream.status === 308) {
      return new Response("Media upstream redirects are not allowed.", { status: 502 });
    }
    if (![200, 206, 404, 416].includes(upstream.status)) {
      return new Response("Media storage is temporarily unavailable.", { status: 502 });
    }
    return new Response(request.method === "HEAD" ? null : upstream.body, {
      status: upstream.status,
      headers: responseHeaders(upstream),
    });
  } catch {
    return new Response("Media storage is temporarily unavailable.", { status: 502 });
  }
}

export { approvedMediaItem, getB2Config, safeObjectKey, territoryAllowsRequest };
