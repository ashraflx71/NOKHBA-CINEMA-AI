import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const serviceWorker = readFileSync("sw.js", "utf8");
const pwa = readFileSync("pwa.js", "utf8");

assert.match(html, /<html[^>]*lang=["']ar["'][^>]*dir=["']rtl["']|<html[^>]*dir=["']rtl["'][^>]*lang=["']ar["']/i,
  "Homepage must remain Arabic RTL.");
assert.match(html, /<section[^>]+class=["'][^"']*hero[^"']*["']/i,
  "The cinematic hero section must exist.");
assert.match(html, /data-fallback=["']\.\/assets\/nokhba-action-hero\.svg["']/,
  "Homepage must retain its local hero fallback.");
assert.match(html, /src=["\']https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/Tears_of_Steel_frame_09_1a\.jpg\?width=1600["\']/,
  "Homepage must use the verified licensed live-action hero still.");
assert.ok(existsSync("assets/nokhba-action-hero.svg"),
  "The local action artwork file must exist.");
assert.match(html, /id=["']watch["']/,
  "The existing homepage player anchor must remain available.");
assert.match(html, /class=["']player-frame["'][\s\S]*?<iframe\b/i,
  "The primary embedded player iframe must remain in the homepage player frame.");
assert.match(html, /class=["']player-info["'][\s\S]*?<h3[\s\S]*?<p[\s\S]*class=["']rights["']/i,
  "The player title, description, and rights notice must remain available to the player bridge.");
assert.match(html, /id=["']featuredFilms["']/,
  "Featured films section must exist.");
assert.ok((html.match(/class=["']film-card["']/g) || []).length >= 10,
  "At least ten curated licensed film cards must be present.");
assert.match(html, /aspect-ratio:2\/3/,
  "Film artwork must use portrait poster proportions.");
assert.match(html, /id=["']categories["']/,
  "Film categories section must exist.");
assert.match(html, /id=["']filmSearch["']/,
  "Homepage film search input must exist.");
assert.match(html, /id=["']homeSearch["']/,
  "Homepage search form must exist.");
assert.ok(serviceWorker.includes("./assets/nokhba-action-hero.svg"),
  "The original hero artwork must be included in the offline app shell.");
assert.match(pwa, /import\(["']\.\/cinema-player-bridge\.mjs["']\)/,
  "PWA entry point must continue initializing the existing player bridge.");
assert.ok(!html.includes("ضع هنا قسم"), "No old placeholder section may remain.");

console.log("Homepage contract OK: RTL, licensed action hero with local fallback, offline asset, player bridge, 10+ posters, categories, and search.");
