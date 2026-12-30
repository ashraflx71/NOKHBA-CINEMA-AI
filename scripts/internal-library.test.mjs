import { before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import vm from "node:vm";

const catalog = JSON.parse(await readFile(new URL("../library/catalog.json", import.meta.url), "utf8"));
const legacyPage = await readFile(new URL("../movies.html", import.meta.url), "utf8");
const libraryPage = await readFile(new URL("../licensed-library.html", import.meta.url), "utf8");
const videosPage = await readFile(new URL("../videos.html", import.meta.url), "utf8");
const foreignPage = await readFile(new URL("../foreign-movies.html", import.meta.url), "utf8");

// Execute the real path and approval validators from the production page,
// rather than merely checking that selected source-code strings exist.
const safePathSource = libraryPage.split("\n").find((line) => line.trimStart().startsWith("const safePath="));
const approvedSource = libraryPage.split("\n").find((line) => line.trimStart().startsWith("const approved="));
const validatorContext = {
  location: { origin: "https://nokhba.example" },
  URL,
};

before(() => {
  assert.ok(safePathSource, "production safePath validator must exist");
  assert.ok(approvedSource, "production approved validator must exist");
  vm.runInNewContext(`
  const categories = [
    {id:"short-videos"},{id:"short-films"},{id:"foreign-films"},{id:"western"},{id:"action-films"},{id:"arabic-films"},
    {id:"arabic-series"},{id:"turkish-series"},{id:"masr-theatre"},{id:"documentaries"},{id:"animation"}
  ];
  const allowedCategories = new Set(categories.map(c => c.id));
  const featureFilmCategories = new Set(["foreign-films","western","action-films","arabic-films","documentaries","animation"]);
  ${safePathSource}
  ${approvedSource}
  globalThis.validatePath = safePath;
  globalThis.validateItem = approved;
`, validatorContext);
});
const validFilm = () => ({
  id: "test-film",
  title: "اختبار فيلم",
  description: "وصف اختباري لعمل مرخص",
  language: "en",
  sourceRef: "https://rights.example/test-film",
  category: "western",
  year: 1926,
  durationMinutes: 66,
  mediaPath: "/media/test-film.mp4",
  posterPath: "/media/test-film.svg",
  rights: {
    status: "approved",
    basis: "Public-domain review with documented local assessment",
    reviewedAt: "2026-12-23",
    evidenceRef: "RIGHTS-REVIEW-001",
    territory: "Egypt",
    commercialUse: true,
    audioEvidenceRef: "AUDIO-TEST-001",
    musicEvidenceRef: "MUSIC-TEST-001",
    posterEvidenceRef: "POSTER-TEST-001"
  }
});

test("legacy movies page routes to the internal library and never embeds external viewing providers", () => {
  assert.match(legacyPage, /id="nokhbaPlayer"/);
  assert.match(legacyPage, /licensed-library[.]html/);
  assert.match(legacyPage, /لا روابط مشاهدة خارجية/);
  assert.doesNotMatch(legacyPage, /function playEmbedded|archive[.]org|video[.]blender[.]org|<iframe/i);
  assert.doesNotMatch(legacyPage, /youtube|ytimg|data-play-youtube|data-play-peertube/i);
});

test("every published catalogue item has local media, local poster, and independently recorded rights evidence", async () => {
  for (const item of catalog.items) {
    assert.equal(validatorContext.validateItem(item), true, "catalogue item must pass the production approval validator: " + item?.id);
    assert.equal(typeof item.description, "string");
    assert.ok(item.description.trim().length > 0, "published item needs a verified description");
    assert.equal(typeof item.language, "string");
    assert.ok(item.language.trim().length > 0, "published item needs a verified language");
    assert.equal(typeof item.sourceRef, "string");
    assert.ok(item.sourceRef.trim().length > 0, "published item needs an exact source reference");
    assert.equal(typeof item.rights.audioEvidenceRef, "string");
    assert.ok(item.rights.audioEvidenceRef.trim().length > 0, "audio rights need separate evidence");
    assert.equal(typeof item.rights.musicEvidenceRef, "string");
    assert.ok(item.rights.musicEvidenceRef.trim().length > 0, "music rights need separate evidence");
    assert.equal(typeof item.rights.posterEvidenceRef, "string");
    assert.ok(item.rights.posterEvidenceRef.trim().length > 0, "poster rights need separate evidence");
    for (const path of [item.mediaPath, item.posterPath, ...(item.subtitlePath ? [item.subtitlePath] : [])]) {
      assert.match(path, /^\/media\//, "published assets must be same-origin /media files");
      const file = await stat(new URL("../" + path.slice(1), import.meta.url));
      assert.ok(file.isFile() && file.size > 0, "published asset must exist and be non-empty: " + path);
    }
    if (item.subtitlePath) {
      assert.equal(typeof item.rights.subtitleEvidenceRef, "string");
      assert.ok(item.rights.subtitleEvidenceRef.trim().length > 0, "subtitle rights need separate evidence");
    }
  }
});

test("the rights-gated catalog defines requested sections and starts empty", () => {
  const ids = catalog.categories.map((category) => category.id);
  for (const id of ["foreign-films", "short-films", "short-videos", "western", "arabic-films", "arabic-series", "masr-theatre", "documentaries", "animation"]) {
    assert.ok(ids.includes(id), "missing category: " + id);
  }
  assert.deepEqual(catalog.items, [], "catalog must not invent unlicensed titles");
  assert.match(libraryPage, /fetch\("\.\/library\/catalog\.json"/);
});

test("the separate rights-gated library has no external viewing providers or iframe embeds", () => {
  assert.doesNotMatch(libraryPage, /<iframe|youtube\.com|archive\.org|video\.blender\.org|wikimedia\.org|commons\.wikimedia/i);
});

test("foreign feature films require complete films and the full rights-gated catalog route", () => {
  assert.ok(catalog.categories.some((category) => category.id === "foreign-films"));
  assert.match(libraryPage, /foreign-films/);
  assert.match(foreignPage, /licensed-library\.html\?category=foreign-films/);
  assert.match(foreignPage, /curated-collections\.html/);
  assert.match(libraryPage, /durationMinutes>=60/);
});

test("production path validator accepts only canonical same-origin /media paths", () => {
  assert.equal(validatorContext.validatePath("/media/feature.mp4"), "/media/feature.mp4");
  for (const unsafe of [
    "https://evil.example/media/feature.mp4",
    "//evil.example/media/feature.mp4",
    "/images/poster.jpg",
    "/media/../private/secret.mp4",
    "/media/%2e%2e/private.mp4",
    "/media/a\\\\b.mp4",
    "/media/a b.mp4",
    "",
    null,
    42
  ]) {
    assert.equal(validatorContext.validatePath(unsafe), null, "must reject " + String(unsafe));
  }
});

test("production approval validator accepts a complete, documented feature-film record", () => {
  assert.equal(validatorContext.validateItem(validFilm()), true);
});

test("foreign feature films require a verified runtime of at least 60 minutes", () => {
  const item = validFilm();
  item.category = "foreign-films";
  item.durationMinutes = 60;
  assert.equal(validatorContext.validateItem(item), true);
  item.durationMinutes = 59;
  assert.equal(validatorContext.validateItem(item), false);
  delete item.durationMinutes;
  assert.equal(validatorContext.validateItem(item), false);
});

test("production approval validator rejects missing or incomplete rights and unsafe media", () => {
  const mutations = [
    (x) => { x.rights.status = "pending"; },
    (x) => { x.rights.basis = "  "; },
    (x) => { x.rights.reviewedAt = "not-a-date"; },
    (x) => { x.rights.evidenceRef = ""; },
    (x) => { x.rights.territory = ""; },
    (x) => { x.rights.commercialUse = false; },
    (x) => { x.sourceRef = ""; },
    (x) => { x.rights.audioEvidenceRef = ""; },
    (x) => { x.rights.musicEvidenceRef = ""; },
    (x) => { x.rights.posterEvidenceRef = ""; },
    (x) => { x.mediaPath = "https://outside.example/film.mp4"; },
    (x) => { x.posterPath = "/media/../private/poster.jpg"; },
    (x) => { x.durationMinutes = 59; },
    (x) => { x.category = "unlisted"; }
  ];
  for (const mutate of mutations) {
    const item = validFilm();
    mutate(item);
    assert.equal(validatorContext.validateItem(item), false);
  }
  assert.equal(validatorContext.validateItem(null), false);
});


test("short films are a distinct complete-work category under 60 minutes", () => {
  const item = validFilm();
  item.category = "short-films";
  item.durationMinutes = 12;
  assert.equal(validatorContext.validateItem(item), true);
  for (const duration of [0, 60, 90, 12.5, null]) {
    const invalid = { ...item, durationMinutes: duration };
    assert.equal(validatorContext.validateItem(invalid), false, "must reject short-film duration " + duration);
  }
  delete item.durationMinutes;
  item.durationSeconds = 30;
  assert.equal(validatorContext.validateItem(item), false, "short films require a verified whole-minute runtime");
});

test("short videos require a verified duration below 60 minutes and full commercial rights", () => {
  const item = validFilm();
  item.category = "short-videos";
  item.durationMinutes = 59;
  assert.equal(validatorContext.validateItem(item), true);
  for (const duration of [0, 60, 90, 59.5, null]) {
    const invalid = { ...item, durationMinutes: duration };
    assert.equal(validatorContext.validateItem(invalid), false, "must reject short-video duration " + duration);
  }
  item.durationMinutes = 12;
  item.rights.commercialUse = false;
  assert.equal(validatorContext.validateItem(item), false, "commercial hosting rights remain mandatory");
  item.rights.commercialUse = true;
  delete item.durationMinutes;
  item.durationSeconds = 30;
  assert.equal(validatorContext.validateItem(item), true, "clips shorter than one minute must be supported");
  for (const durationSeconds of [0, 3600, 5000, 1.5, null]) {
    const invalid = { ...item, durationSeconds };
    assert.equal(validatorContext.validateItem(invalid), false, "must reject short clip duration in seconds " + durationSeconds);
  }
});

test("action films require reviewed Arabic WebVTT subtitles on the same site", () => {
  const item = validFilm();
  item.category = "action-films";
  assert.equal(validatorContext.validateItem(item), false, "missing Arabic subtitle must fail");
  item.subtitleLanguage = "ar";
  item.subtitleStatus = "reviewed";
  item.subtitlePath = "/media/test-film-ar.vtt";
  assert.equal(validatorContext.validateItem(item), false, "subtitle rights must be explicit");
  item.rights.adaptationsAllowed = true;
  item.rights.subtitleEvidenceRef = "SUBTITLE-TEST-001";
  assert.equal(validatorContext.validateItem(item), true);
  item.subtitlePath = "https://outside.example/subtitles.vtt";
  assert.equal(validatorContext.validateItem(item), false);
  item.subtitlePath = "/media/test-film.srt";
  assert.equal(validatorContext.validateItem(item), false);
});

test("no catalogue page embeds or links to YouTube", () => {
  assert.doesNotMatch(legacyPage, /youtube\.com|ytimg|data-play-youtube/i);
  assert.doesNotMatch(videosPage, /youtube\.com|ytimg|<iframe/i);
  assert.match(videosPage, /المشاهدة معلّقة حتى توثيق الحقوق/);
});

test("comedy library never embeds or links to external viewing providers", async () => {
  const comedyPage = await readFile(new URL("../comedy.html", import.meta.url), "utf8");
  assert.doesNotMatch(comedyPage, /youtube|youtube-nocookie|shahid|workshopproduction|<iframe|<video/i);
  assert.match(comedyPage, /لا توجد عروض معتمدة للمشاهدة الداخلية حالياً/);
  assert.match(comedyPage, /licensed-library\.html/);
});


test("pending film candidates remain private and never enter the public catalogue", async () => {
  const pending = JSON.parse(await readFile(new URL("../.github/rights-review/pending-review.json", import.meta.url), "utf8"));
  const publicPending = JSON.parse(await readFile(new URL("../library/pending-review.json", import.meta.url), "utf8"));
  const redirects = await readFile(new URL("../_redirects", import.meta.url), "utf8");
  assert.match(redirects, /^\/.github\/\*\s+\/404\.html\s+302$/m);
  assert.deepEqual(publicPending.items, [], "public pending-review feed must remain empty");
  assert.equal(pending.schemaVersion, 1);
  assert.ok(Array.isArray(pending.items));
  assert.ok(pending.items.length > 0);
  for (const item of pending.items) {
    assert.equal(item.publicationStatus, "not-published");
    assert.equal(item.rights.status, "pending-verification");
    assert.ok(item.rights.reviewedAt);
    assert.ok(item.rights.filmEvidenceRef);
    assert.ok(item.rights.audioEvidenceRef);
    assert.ok(item.rights.musicEvidenceRef);
    assert.ok(Array.isArray(item.rights.pendingReasons) && item.rights.pendingReasons.length > 0);
    assert.equal(item.mediaPath, null, "unverified media must not have a public local path");
    assert.equal(item.posterPath, null, "unverified poster must not have a public local path");
    assert.ok(!catalog.items.some((published) => published.id === item.id), "pending item must stay out of the public catalogue");
  }
  assert.deepEqual(catalog.items, []);
});
