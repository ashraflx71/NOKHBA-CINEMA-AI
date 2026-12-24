import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const VALKAAMA_SOURCE_URL = "https://www.valkaama.com/download.php?target=media%2Fmovie%2FValkaama_1080_p.mkv";

export async function probeMediaSource(fetchImpl = fetch) {
  let response;
  try {
    response = await fetchImpl(VALKAAMA_SOURCE_URL, {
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

  let bytesRead = 0;
  try {
    bytesRead = (await response.arrayBuffer()).byteLength;
  } catch (error) {
    return { ok: false, status: response.status, contentRange, contentType, reason: "Could not read the bounded range: " + String(error?.message || error).slice(0, 180) };
  }
  if (bytesRead !== end + 1) {
    return { ok: false, status: response.status, contentRange, contentType, bytesRead, reason: "The returned range length does not match Content-Range." };
  }

  let finalHost = "unknown";
  try { finalHost = new URL(response.url || VALKAAMA_SOURCE_URL).hostname; } catch {}
  return { ok: true, status: response.status, contentRange, totalBytes, contentType, finalHost, bytesRead };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = await probeMediaSource();
  const size = result.totalBytes ? (result.totalBytes / (1024 * 1024)).toFixed(2) + " MiB (" + result.totalBytes + " bytes)" : "not established";
  const lines = [
    "## Valkaama official media source probe",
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
  ];
  const markdown = lines.join("\n");
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const fs = await import("node:fs");
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  }
  if (!result.ok) process.exitCode = 1;
}
