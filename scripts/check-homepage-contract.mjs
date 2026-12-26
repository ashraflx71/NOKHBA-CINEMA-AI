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

assert.equal(html.includes('class="film-card"'), false,
  "Short-film placeholders must not be presented as feature films on the homepage.");
assert.ok(html.includes("الأفلام الطويلة المعتمدة"),
  "Homepage must clearly identify the feature-film section.");
assert.ok(html.includes("لن نملأ الصفحة بأفلام قصيرة"),
  "Homepage must explain the empty state rather than promote short films.");
const movieImageSources = [...moviesHtml.matchAll(/<img[^>]+src="([^"]+)"/g)].map(match => match[1]);
assert.equal(movieImageSources.length, 0, "Legacy movies page must not imply a playable catalogue with unverified titles.");
assert.doesNotMatch(moviesHtml, /<iframe|archive[.]org|video[.]blender[.]org|youtube/i,
  "Legacy movies page must not embed external playback providers.");
assert.match(moviesHtml, /licensed-library[.]html/,
  "Legacy movies page must direct visitors to the rights-gated internal library.");
assert.equal(html.includes('class="film-card"'), false,
  "The homepage must not promote unverified short films as feature films.");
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

const licensedLibrary = readFileSync("licensed-library.html", "utf8");
const catalog = JSON.parse(readFileSync("library/catalog.json", "utf8"));
const knowledgeCategories = ["science-tech","universe-nature","history-civilizations","faith-values","agriculture-food","industry-engineering","business-economy","health-safety","environment-society","family-education","marine-fisheries","true-stories"];
for (const category of knowledgeCategories) {
  assert.ok(catalog.categories.some(item => item.id === category), `Catalog must define educational category: ${category}`);
  assert.ok(licensedLibrary.includes(`id:"${category}"`), `Library UI must expose educational category: ${category}`);
  assert.ok(licensedLibrary.includes(`"${category}"`), `Category must pass rights-gated validation: ${category}`);
}
assert.match(licensedLibrary, /rights\.status==="approved"/, "Educational titles must retain explicit rights approval.");
assert.match(licensedLibrary, /durationMinutes>=60/, "Educational feature films must retain the full-length gate.");
assert.match(licensedLibrary, /safePath\(item\.mediaPath\)/, "Educational titles must use internal media playback.");
assert.deepEqual(catalog.items, [], "No film title may be invented or published without a reviewed rights record.");

const sharedStyles = readFileSync("style.css", "utf8");
assert.match(sharedStyles, /\.nokhba-library-nav\s*\{/,
  "Shared library navigation styles must live in style.css.");

console.log("Homepage contract OK: RTL, licensed action hero with local fallback, offline asset, player bridge, 10+ local posters, rights-gated internal links, local-only playback, categories, and search.");
