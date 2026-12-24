import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const serviceWorker = readFileSync("sw.js", "utf8");
const moviesHtml = readFileSync("movies.html", "utf8");
const pwa = readFileSync("pwa.js", "utf8");

assert.match(html, /<html[^>]*lang=["']ar["'][^>]*dir=["']rtl["']|<html[^>]*dir=["']rtl["'][^>]*lang=["']ar["']/i,
  "Homepage must remain Arabic RTL.");
assert.match(html, /<section[^>]+class=["'][^"']*hero[^"']*["']/i,
  "The cinematic hero section must exist.");
assert.match(html, /data-fallback=["']\.\/assets\/nokhba-action-hero\.svg["']/,
  "Homepage must retain its local hero fallback.");
assert.match(html, /src=["\']\.\/assets\/nokhba-action-hero\.svg["\']/,
  "Homepage must use the local NOKHBA action hero artwork.");
assert.ok(existsSync("assets/nokhba-action-hero.svg"),
  "The local action artwork file must exist.");
assert.match(html, /id=["']featuredFilms["']/,
  "Featured films section must exist.");

const featuredCards = [...html.matchAll(/<a class="film-card"[^>]*>/g)].map(match => match[0]);
assert.ok(featuredCards.length >= 10, "At least ten curated film cards must be present.");
for (const card of featuredCards) {
  assert.match(card, /href=["']\.\/licensed-library\.html#catalog-title["']/,
    "Featured cards must stay inside the rights-gated NOKHBA library.");
}
assert.doesNotMatch(html, /href=["']\.\/movies\.html["'][A-Za-z0-9-]+["']/,
  "Malformed legacy film-card links must not return.");
assert.doesNotMatch(html, /archive[.]org\/embed|video[.]blender[.]org\/videos\/embed|playEmbedded/,
  "Homepage must not reintroduce external playback providers.");
assert.match(html, /function playLocalMedia\(/,
  "Homepage playback must use the same-origin local media player.");
assert.ok(html.includes("\\/media\\/"),
  "Local playback must be restricted to the internal media directory.");

const featuredPosterSlugs = ["tears-of-steel","sintel","charge","spring","elephants-dream","cosmos-laundromat","sprite-fright","daily-dweebs","big-buck-bunny","coffee-run","glass-half"];
for (const slug of featuredPosterSlugs) {
  const posterPath = `assets/posters/${slug}.svg`;
  assert.ok(existsSync(posterPath), "Local homepage poster artwork must exist: " + posterPath);
  assert.ok(html.includes(`./${posterPath}`), "Homepage must reference local poster artwork: " + posterPath);
}
assert.doesNotMatch(html, /<img[^>]+src=["']https?:\/\/(?:thumb\.)?wikimedia\.org/i,
  "Homepage film-card images must not load directly from Wikimedia.");
const movieImageSources = [...moviesHtml.matchAll(/<img[^>]+src="([^"]+)"/g)].map(match => match[1]);
assert.equal(movieImageSources.length, 0, "Legacy movies page must not imply a playable catalogue with unverified titles.");
assert.doesNotMatch(moviesHtml, /<iframe|archive[.]org|video[.]blender[.]org|youtube/i,
  "Legacy movies page must not embed external playback providers.");
assert.match(moviesHtml, /licensed-library[.]html/,
  "Legacy movies page must direct visitors to the rights-gated internal library.");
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
assert.ok(!pwa.includes("cinema-player-bridge"), "PWA must not initialize the legacy external player bridge.");
assert.ok(!html.includes("ضع هنا قسم"), "No old placeholder section may remain.");


const libraryPages = [
  "movies.html", "videos.html", "nature.html", "science-fiction.html",
  "animation.html", "comedy.html", "islamic-heritage.html",
  "posters.html", "gallery.html", "marketplace.html", "about.html"
];
for (const page of libraryPages) {
  assert.ok(existsSync(page), `Library page must exist: ${page}`);
  const pageHtml = readFileSync(page, "utf8");
  assert.match(pageHtml, /<nav[^>]+class=["'][^"']*nokhba-library-nav/i,
    `${page} must include the shared library navigation.`);
  assert.match(pageHtml, /href=["'](?:\.\/)?style\.css["']/i,
    `${page} must load the shared stylesheet.`);
  for (const destination of ["index.html", ...libraryPages]) {
    assert.ok(pageHtml.includes(`href="./${destination}"`) || pageHtml.includes(`href="${destination}"`),
      `${page} must link to ${destination} in the library navigation.`);
  }
  assert.ok(!/<style id=["']nokhba-library-navigation["']>/i.test(pageHtml),
    `${page} must not duplicate the shared navigation CSS inline.`);
}
const sharedStyles = readFileSync("style.css", "utf8");
assert.match(sharedStyles, /\.nokhba-library-nav\s*\{/,
  "Shared library navigation styles must live in style.css.");

console.log("Homepage contract OK: RTL, licensed action hero with local fallback, offline asset, player bridge, 10+ local posters, rights-gated internal links, local-only playback, categories, and search.");
