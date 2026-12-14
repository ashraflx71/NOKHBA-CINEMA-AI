import { readFileSync } from "node:fs";

const html = readFileSync("studio.html", "utf8");
const blocks = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
if (blocks.length === 0) throw new Error("No inline studio scripts were found.");
if (blocks.some((block) => block[1].trim().length === 0)) {
  throw new Error("An inline studio script is empty.");
}
if (/(?:CINEMA_APP_KEY|NOKHBA_API_KEY|Authorization\s*:|x-api-key)/i.test(html)) {
  throw new Error("A server credential or authorization header must not appear in browser HTML.");
}
console.log("Checked " + blocks.length + " inline studio script block(s); no browser-side credentials found.");
