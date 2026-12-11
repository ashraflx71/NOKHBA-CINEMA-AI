import { readFileSync } from "node:fs";

const config = readFileSync("gateway/wrangler.toml", "utf8");
const studio = readFileSync("studio.html", "utf8");
const headers = readFileSync("_headers", "utf8");

if (!/^workers_dev\s*=\s*false\s*$/m.test(config)) {
  throw new Error("Public Workers.dev access must remain disabled until authentication is verified.");
}
if (!/^preview_urls\s*=\s*false\s*$/m.test(config)) {
  throw new Error("Worker preview URLs must remain disabled until authentication is verified.");
}
if (/https:\/\/nokhba-cinema-ai-gateway\.ashraflx71\.workers\.dev/i.test(studio)) {
  throw new Error("The static studio must not call the unauthenticated public gateway.");
}
const aiButton = studio.match(/<button\b[^>]*\bid=["']aiScriptButton["'][^>]*>/i)?.[0] || "";
if (!/(?:^|\s)disabled(?:\s|=|>)/i.test(aiButton)) {
  throw new Error("The AI screenplay button must remain natively disabled until identity verification is live.");
}
if (/connect-src[^;]*nokhba-cinema-ai-gateway/i.test(headers)) {
  throw new Error("The static site's CSP must not allow the disabled public gateway.");
}
console.log("Gateway public-access containment checks passed.");
