import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const html = readFileSync("studio.html", "utf8");
const blocks = [...html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi)];
if (blocks.length === 0) throw new Error("No inline studio scripts were found.");
for (let index = 0; index < blocks.length; index += 1) {
  // Compilation only: cached data is produced for the syntax check; runInContext
  // and runInThisContext are deliberately never called.
  const compiled = new Script(blocks[index][1], {
    filename: "studio-inline-" + (index + 1) + ".js",
  });
  const cachedData = compiled.createCachedData();
  if (cachedData.byteLength === 0) {
    throw new Error("Inline studio script compilation produced no validation data.");
  }
}
if (/(?:CINEMA_APP_KEY|NOKHBA_API_KEY|Authorization\\s*:|x-api-key)/i.test(html)) {
  throw new Error("A server credential or authorization header must not appear in browser HTML.");
}
console.log("Checked " + blocks.length + " inline studio script(s); no browser-side credentials found.");
