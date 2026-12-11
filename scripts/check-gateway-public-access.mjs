import { readFileSync } from "node:fs";
import { validateWranglerContainment, validateConnectSrc } from "./gateway-containment-policy.mjs";

const config = readFileSync("gateway/wrangler.toml", "utf8");
const studio = readFileSync("studio.html", "utf8");
const headers = readFileSync("_headers", "utf8");

validateWranglerContainment(config);

if (/https:\/\/nokhba-cinema-ai-gateway\.ashraflx71\.workers\.dev/i.test(studio)) {
  throw new Error("The static studio must not call the unauthenticated public gateway.");
}
const aiButton = studio.match(/<button\b[^>]*\bid=["']aiScriptButton["'][^>]*>/i)?.[0] || "";
if (!/(?:^|\s)disabled(?:\s|=|>)/i.test(aiButton)) {
  throw new Error("The AI screenplay button must remain natively disabled until identity verification is live.");
}
validateConnectSrc(headers);
console.log("Gateway public-access containment checks passed.");
