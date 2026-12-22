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
assert.match(html, /id=["']featuredFilms["']/,
  "Featured films section must exist.");

const featuredPosterUrls = [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/Tos-poster.png/500px-Tos-poster.png",
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Sintel_poster.jpg/500px-Sintel_poster.jpg",
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fd/Charge-movie_poster.jpg/500px-Charge-movie_poster.jpg",
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/25/Spring2019AlphaPosterBlender.jpg/500px-Spring2019AlphaPosterBlender.jpg",
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0c/ElephantsDreamPoster.jpg/500px-ElephantsDreamPoster.jpg",
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/CosmosLaundromatPoster.jpg/500px-CosmosLaundromatPoster.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/9/98/Sprite_Fright-movie_poster.png/500px-Sprite_Fright-movie_poster.png",
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0f/The_Daily_Dweebs-movie_poster.png/500px-The_Daily_Dweebs-movie_poster.png",
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Big_buck_bunny_poster_big.jpg/500px-Big_buck_bunny_poster_big.jpg",
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Coffee_Run-movie_poster.png/500px-Coffee_Run-movie_poster.png",
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2c/Glass_Half_-_screenshot-Min_and_Max_artwork_style.png/960px-Glass_Half_-_screenshot-Min_and_Max_artwork_style.png"
];
for (const posterUrl of featuredPosterUrls) {
  assert.ok(html.includes(posterUrl), "Homepage must use the verified direct poster thumbnail: " + posterUrl);
}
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


assert.match(html, /#watch\\{display:block/,\n  "Homepage player section must be visible before a film is selected.");\nassert.match(html, /class=["\']player-frame["\'][^>]*>[\s\S]*?<iframe[^>]*hidden/i,
  "Homepage must provide the iframe mount required by the player bridge.");
assert.match(html, /querySelector\(["\']\.player-frame iframe["\']\)/,
  "Homepage playback must reuse the stable iframe mount.");
assert.match(html, /homeFilmIds=\{/,
  "Homepage must map its curated film cards to their official video IDs.");
assert.match(html, /homePeerTubeIds=\{/,
  "Homepage must map Tears of Steel to its official PeerTube source.");
assert.match(html, /#featuredFilms a\.film-card[\s\S]*?addEventListener\(["\']click["\']/,
  "Supported homepage film cards must start playback without leaving the homepage.");
const movieLibrary = readFileSync("movies.html", "utf8");
const homepageYoutubeMap = html.match(/const homeFilmIds=\{([^}]+)\}/)?.[1] || "";
const homepagePeerTubeMap = html.match(/const homePeerTubeIds=\{([^}]+)\}/)?.[1] || "";
const libraryYoutubeIds = new Set([...movieLibrary.matchAll(/data-play-youtube=["']([^"']+)["']/g)].map(match => match[1]));
const libraryPeerTubeIds = new Set([...movieLibrary.matchAll(/data-play-peertube=["']([^"']+)["']/g)].map(match => match[1]));
for (const [, videoId] of homepageYoutubeMap.matchAll(/'[^']+':'([^']+)'/g)) {
  assert.ok(libraryYoutubeIds.has(videoId), "Homepage YouTube source must also exist in the curated movie library: " + videoId);
}
for (const [, videoId] of homepagePeerTubeMap.matchAll(/'[^']+':'([^']+)'/g)) {
  assert.ok(libraryPeerTubeIds.has(videoId), "Homepage PeerTube source must also exist in the curated movie library: " + videoId);
}
assert.match(html, /else\{\s*return;\s*\}/,
  "Unverified homepage film cards must keep their normal library link instead of attempting playback.");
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

console.log("Homepage contract OK: RTL, licensed action hero with local fallback, offline asset, player bridge, 10+ posters, categories, and search.");
