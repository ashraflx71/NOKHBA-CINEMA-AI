import { readFileSync } from "node:fs";

const html = readFileSync("studio.html", "utf8");
const blocks = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\\/script\\b[^>]*>/gi)]
  .filter((block) => block[1].trim().length > 0);
if (blocks.length === 0) throw new Error("No inline studio scripts were found.");
if (/(?:CINEMA_APP_KEY|NOKHBA_API_KEY|Authorization\s*:|x-api-key)/i.test(html)) {
  throw new Error("A server credential or authorization header must not appear in browser HTML.");
}
console.log("Checked " + blocks.length + " inline studio script block(s); no browser-side credentials found.");
