import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const VALKAAMA_SOURCE_URLS = Object.freeze({
  "1080p": "https://www.valkaama.com/download.php?target=media%2Fmovie%2FValkaama_1080_p.mkv",
  "720p": "https://www.valkaama.com/download.php?target=media%2Fmovie%2FValkaama_720p.mkv"
});
export const VALKAAMA_SOURCE_URL = VALKAAMA_SOURCE_URLS["1080p"];

export async function probeMediaSource(fetchImpl = fetch, sourceUrl = VALKAAMA_SOURCE_URL) {
  let response;
  try {
    response = await fetchImpl(sourceUrl, {
      method: "GET",
      headers: {
        Range: "bytes=0-1023",
        Accept: "video/x-matroska,application/octet-stream;q=0.9,*/*;q=0.8"
      },
      redirect: "follow",
      signal: AbortSignal.timeout(20000)
    });
  } catch (error) {
    return { ok: false, reason: "Request failed: " + String(error?.message || error).slice(0, 240) };
  }

  const contentRange = response.headers.get("content-range") || "";
  const contentType = response.headers.get("content-type") || "unknown";
  const match = /^bytes 0-(\d+)\/(\d+)$/i.exec(contentRange);
  if (response.status !== 206 || !match) {
    try { await response.body?.cancel(); } catch {}
    return {
      ok: false,
      status: response.status,
      contentRange: contentRange || "not provided",
      contentType,
      reason: "The source did not return a valid HTTP 206 byte-range response."
    };
  }

  const end = Number(match[1]);
  const totalBytes = Number(match[2]);
  if (!Number.isSafeInteger(end) || end < 0 || end > 1023 || !Number.isSafeInteger(totalBytes) || totalBytes <= end) {
    try { await response.body?.cancel(); } catch {}
    return { ok: false, status: response.status, contentRange, contentType, reason: "The source returned an invalid or incomplete Content-Range." };
  }

  const expectedBytes = end + 1;
  let bytesRead = 0;
  const reader = response.body?.getReader();
  if (!reader) {
    return { ok: false, status: response.status, contentRange, contentType, bytesRead, reason: "The source returned no readable media body." };
  }
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytesRead += value?.byteLength || 0;
      if (bytesRead > expectedBytes) {
        try { await reader.cancel("Response exceeded the requested byte range."); } catch {}
        return { ok: false, status: response.status, contentRange, contentType, bytesRead, reason: "The response body exceeded the declared byte range and was cancelled." };
      }
    }
  } catch (error) {
    return { ok: false, status: response.status, contentRange, contentType, bytesRead, reason: "Could not read the bounded range: " + String(error?.message || error).slice(0, 180) };
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  if (bytesRead !== expectedBytes) {
    return { ok: false, status: response.status, contentRange, contentType, bytesRead, reason: "The returned range length does not match Content-Range." };
  }

  let finalHost = "unknown";
  try { finalHost = new URL(response.url || sourceUrl).hostname; } catch {}
  return { ok: true, status: response.status, contentRange, totalBytes, contentType, finalHost, bytesRead };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const results = await Promise.all(Object.entries(VALKAAMA_SOURCE_URLS).map(async ([quality, url]) => ({
    quality,
    result: await probeMediaSource(fetch, url)
  })));
  const lines = ["## Valkaama official media source probes", ""];
  for (const { quality, result } of results) {
    const size = result.totalBytes ? (result.totalBytes / (1024 * 1024)).toFixed(2) + " MiB (" + result.totalBytes + " bytes)" : "not established";
    lines.push(
      "### " + quality,
      "",
      "- Byte-range support: **" + (result.ok ? "PASS" : "NOT VERIFIED") + "**",
      "- HTTP status: " + (result.status ?? "request error"),
      "- Content-Range: " + (result.contentRange || "not provided"),
      "- Reported file size: " + size,
      "- Media type: " + (result.contentType || "unknown"),
      "- Final host: " + (result.finalHost || "not established"),
      "- Bytes read: " + (result.bytesRead ?? 0) + " (maximum requested: 1,024)",
      "- Result: " + (result.reason || "A bounded range response was verified; the full film was not downloaded."),
      ""
    );
  }
  const markdown = lines.join("\\n");
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const fs = await import("node:fs");
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  }
  if (results.some(({ result }) => !result.ok)) process.exitCode = 1;
}
