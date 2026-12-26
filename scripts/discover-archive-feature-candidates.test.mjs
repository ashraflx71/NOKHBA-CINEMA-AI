import test from "node:test";
import assert from "node:assert/strict";
import { assessArchiveMetadata, discoverCandidates, discoverCandidateReport, DISCOVERY_CATEGORIES, isInappropriateContentMetadata, isNonFilmFormatMetadata, parseDurationSeconds } from "./discover-archive-feature-candidates.mjs";

test("accepts only verified full-length duration formats", () => {
  assert.equal(parseDurationSeconds("1:00:00"), 3600);
  assert.equal(parseDurationSeconds("01:22:31"), 4951);
  assert.equal(parseDurationSeconds("59:59"), null);
  assert.equal(parseDurationSeconds("unknown"), null);
  assert.equal(parseDurationSeconds(5400), 5400);
  assert.equal(parseDurationSeconds(3600), 3600);
  assert.equal(parseDurationSeconds(90), null);
});

test("excludes explicit sexual and adult-content metadata", () => {
  assert.equal(isInappropriateContentMetadata({ title: "Erotic feature film" }), true);
  assert.equal(isInappropriateContentMetadata({ subject: ["Classic cinema", "Pornography"] }), true);
  assert.equal(isInappropriateContentMetadata({ description: "Contains nudity and sexual content" }), true);
  assert.equal(isInappropriateContentMetadata({ title: "فيلم إباحي" }), true);
  assert.equal(isInappropriateContentMetadata({ description: "مشاهد تعري" }), true);
  assert.equal(isInappropriateContentMetadata({ title: "Family adventure", genre: ["Adventure", "Comedy"] }), false);
});

test("excludes obvious interviews, talks, panels, and events from film discovery", () => {
  for (const title of [
    "Journalist Interview with the Mayor",
    "2015 Davis International Film Festival Ceremony",
    "2016 Davis International Film Festival: Opening & Awards Ceremony",
    "Community Forum: Public Safety Panel",
    "Film Festival Roundtable",
    "Library Events: Local History Lecture",
    "Epic Conversations with John Michael Boyer",
    "Full Megacast: City Council Meeting",
    "ندوة عن التاريخ المحلي",
    "مقابلة تلفزيونية مع الكاتب",
    "Dars Na7w - Ch.Mazid 16OCT2011",
    "Arabic Lesson: Grammar Basics",
    "درس نحو للمرحلة الثانوية"
  ]) {
    assert.equal(isNonFilmFormatMetadata({ title }), true, title);
    const result = assessArchiveMetadata("non-film-record", {
      metadata: { title, runtime: "1:20:00", licenseurl: "https://creativecommons.org/licenses/by/4.0/" },
      files: [{ name: "recording.mp4", size: "1000000", format: "MPEG4" }]
    });
    assert.equal(result.nonFilmFormatFlag, true);
    assert.equal(result.status, "excluded-non-film-format");
    assert.equal(result.approvedForPublication, false);
  }
  assert.equal(isNonFilmFormatMetadata({ title: "The Last Adventure — Feature Film" }), false);
});


test("filters real-world civic, library, symposium, and broadcast-event records seen in discovery batches", () => {
  for (const title of [
    "2016 Greater West Bloomfield Michigan Week",
    "2018 Lake Oswego Reads: Polar Bears",
    "2018 Montana Stream Access Law Symposium p3",
    "36th Public Land Law Review #2",
    "08-07-2018 Regular Session",
    "Arlington Land Trust - May 14, 2024",
    "Albany Hill Community Walk",
    "Town of Apple Valley's 2023 Wildlife Presentation",
    "Pricing The Planet (2015) Ep 1 : ALJAZ : October 6, 2017 11:00pm-12:00am AST",
    "جلسة عادية لمجلس محلي",
    "Berwick Public Library - Wildlife Encounters 7/21/2023",
    "Berwick Public Library • Corrie Ann Borges • Maine’s Winged Wonders",
    '"Keep the Field in Broomfield" - Open Space Speaker Series - April 4, 2018',
    "Dummerston Conservation Commission: Living with Black Bears",
    "Putney Selectboard Mtg 10/24/18",
    "Front Range Mountain Lion Research Presentation by Mat Alldredge",
    "Public Information: Guilford - Beech Leaf Disease Community Awareness",
    "Butter & Egg Days 2025: FULL PARADE",
    "Energy Week: 3/15/18",
    "Gardening For Hot People (Episode 04) Save the Monarch, Save the World",
    "The Need for a 2014 Water Bond - Local Perspectives"
  ]) {
    assert.equal(isNonFilmFormatMetadata({ title }), true, title);
    const result = assessArchiveMetadata("event-record", {
      metadata: { title, runtime: "1:20:00", licenseurl: "https://creativecommons.org/licenses/by/4.0/" },
      files: [{ name: "recording.mp4", size: "1000000", format: "MPEG4" }]
    });
    assert.equal(result.status, "excluded-non-film-format");
    assert.equal(result.approvedForPublication, false);
  }
  for (const title of [
    "Animal Planet 2015 Butterfly Discovery Channel Wildlife Animals Documentary",
    "Midway Atoll: Earth Day",
    "The Last Adventure — Feature Film",
    "Wildlife: A Complete Nature Documentary",
    "The Public Library of Alexandria — A Historical Documentary"
  ]) {
    assert.equal(isNonFilmFormatMetadata({ title }), false, title);
  }
});

test("flags inappropriate titles as excluded and never approved", () => {
  const result = assessArchiveMetadata("adult-sample", {
    metadata: { title: "Erotic feature", runtime: "1:25:00", licenseurl: "https://creativecommons.org/licenses/by/4.0/" },
    files: [{ name: "feature.mp4", size: "1000000", format: "MPEG4" }],
  });
  assert.equal(result.inappropriateContentFlag, true);
  assert.equal(result.status, "excluded-by-content-metadata");
  assert.equal(result.approvedForPublication, false);
  assert.ok(result.reasons.includes("excluded-inappropriate-content-metadata"));
});

test("returns a candidate, never an approved catalog entry, and requires content review", () => {
  const result = assessArchiveMetadata("sample-feature", {
    metadata: { title: "Sample Feature", runtime: "1:25:00", licenseurl: "https://creativecommons.org/licenses/by/4.0/", usage: "Creative Commons Attribution 4.0" },
    files: [{ name: "sample.mp4", size: "1000000000", format: "MPEG4" }, { name: "alternate.ogv", size: "500000000", format: "Ogg Video" }],
  });
  assert.equal(result.status, "candidate-only");
  assert.equal(result.approvedForPublication, false);
  assert.equal(result.licenseEligible, true);
  assert.equal(result.rightsDeclaration, "Creative Commons Attribution 4.0");
  assert.equal(result.durationSeconds, 5100);
  assert.equal(result.videoFiles.length, 2);
  assert.equal(result.contentReviewRequired, true);
});

test("rejects NC licenses, short films, and missing video files", () => {
  const result = assessArchiveMetadata("bad-sample", {
    metadata: { runtime: "22:00", licenseurl: "https://creativecommons.org/licenses/by-nc/4.0/", rights: "Non-commercial use only" },
    files: [{ name: "poster.jpg", size: "1000" }],
  });
  assert.equal(result.approvedForPublication, false);
  assert.equal(result.licenseEligible, false);
  assert.equal(result.rightsDeclaration, "Non-commercial use only");
  assert.equal(result.durationSeconds, null);
  assert.deepEqual(result.reasons, [
    "duration-not-verified-or-under-60-minutes",
    "commercial-license-not-verified",
    "downloadable-video-file-not-found",
  ]);
});

test("scans the requested page window deterministically and excludes flagged content", async () => {
  const requestedPages = [];
  const fetchImpl = async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/advancedsearch.php")) {
      requestedPages.push(Number(url.searchParams.get("page")));
      return {
        ok: true,
        json: async () => ({ response: { docs: [{ identifier: `feature-${url.searchParams.get("page")}` }, { identifier: "adult-feature" }] } }),
      };
    }
    const adult = url.pathname.endsWith("/adult-feature");
    return {
      ok: true,
      json: async () => ({
        metadata: { title: adult ? "Pornography feature" : "Feature", runtime: "1:00:00", licenseurl: "https://creativecommons.org/licenses/by/4.0/" },
        files: [{ name: "feature.mp4", size: "1000000", format: "MPEG4" }],
      }),
    };
  };
  const candidates = await discoverCandidates({ startPage: 7, pages: 2, rows: 2, fetchImpl });
  assert.deepEqual(requestedPages, [7, 8]);
  assert.equal(candidates.length, 2);
  assert.ok(candidates.every(item => !item.inappropriateContentFlag));
});

test("provides bounded film and documentary categories with fixed Archive queries", () => {
  const filmCategories = ["all", "feature-films", "action-adventure", "animation", "arabic-films", "family-animation"];
  const documentaryCategories = ["wildlife", "ocean", "tuna-fisheries", "true-stories", "survival", "environment", "history", "science", "universe-nature", "agriculture-food"];
  for (const category of [...filmCategories, ...documentaryCategories]) {
    assert.equal(typeof DISCOVERY_CATEGORIES[category].query, "string");
    assert.ok(DISCOVERY_CATEGORIES[category].query.length > 0);
  }
  assert.doesNotMatch(DISCOVERY_CATEGORIES.all.query, /documentary/);
  assert.match(DISCOVERY_CATEGORIES["feature-films"].query, /feature film/);
  assert.match(DISCOVERY_CATEGORIES["action-adventure"].query, /adventure/);
  assert.match(DISCOVERY_CATEGORIES["tuna-fisheries"].query, /subject:tuna/);
  assert.match(DISCOVERY_CATEGORIES["tuna-fisheries"].query, /subject:fisheries/);
  assert.match(DISCOVERY_CATEGORIES.animation.query, /animation/);
  assert.match(DISCOVERY_CATEGORIES["arabic-films"].query, /language:ara/);
  for (const category of documentaryCategories) {
    assert.match(DISCOVERY_CATEGORIES[category].query, /subject:documentary/);
    assert.match(DISCOVERY_CATEGORIES[category].query, /description:documentary/);
    assert.doesNotMatch(DISCOVERY_CATEGORIES[category].query, /genre:/);
  }
});

test("scans a topic-specific query and tags every candidate with its category", async () => {
  let searchQuery = "";
  const fetchImpl = async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/advancedsearch.php")) {
      searchQuery = url.searchParams.get("q");
      return { ok: true, json: async () => ({ response: { docs: [{ identifier: "ocean-feature" }] } }) };
    }
    return {
      ok: true,
      json: async () => ({
        metadata: { title: "Ocean Feature", runtime: "1:12:00", licenseurl: "https://creativecommons.org/licenses/by/4.0/" },
        files: [{ name: "ocean.mp4", size: "1000000", format: "MPEG4" }],
      }),
    };
  };
  const candidates = await discoverCandidates({ category: "ocean", pages: 1, rows: 1, fetchImpl });
  assert.match(searchQuery, /subject:ocean/);
  assert.match(searchQuery, /subject:whales/);
  assert.match(searchQuery, /subject:dolphins/);
  assert.match(searchQuery, /subject:coral/);
  assert.match(searchQuery, /subject:deep sea/);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].category, "ocean");
});

test("rejects unknown discovery categories before making upstream requests", async () => {
  let calls = 0;
  await assert.rejects(
    discoverCandidates({ category: "unrestricted-query", fetchImpl: async () => { calls += 1; throw new Error("unexpected"); } }),
    /Unsupported discovery category/
  );
  assert.equal(calls, 0);
});

test("reports archive result totals and inspected records separately from eligible candidates", async () => {
  const fetchImpl = async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/advancedsearch.php")) {
      return { ok: true, json: async () => ({ response: { numFound: 842, docs: [{ identifier: "short-clip" }] } }) };
    }
    return {
      ok: true,
      json: async () => ({
        metadata: { title: "Short clip", runtime: "12:00" },
        files: [{ name: "clip.mp4", size: "1000" }],
      }),
    };
  };
  const report = await discoverCandidateReport({ category: "wildlife", pages: 1, rows: 1, fetchImpl });
  assert.equal(report.category, "wildlife");
  assert.equal(report.totalFound, 842);
  assert.equal(report.recordsScanned, 1);
  assert.equal(report.pagesScanned, 1);
  assert.equal(report.candidates.length, 0);
});


test("continues after a short Archive page when the reported result total has not been reached", async () => {
  const requestedPages = [];
  const fetchImpl = async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/advancedsearch.php")) {
      const page = Number(url.searchParams.get("page"));
      requestedPages.push(page);
      const docsByPage = {
        1: [{ identifier: "partial-one" }],
        2: [{ identifier: "second-one" }, { identifier: "second-two" }],
        3: [{ identifier: "third-one" }, { identifier: "third-two" }],
      };
      return {
        ok: true,
        json: async () => ({ response: { numFound: 5, docs: docsByPage[page] ?? [] } }),
      };
    }
    return {
      ok: true,
      json: async () => ({ metadata: { title: "Unverified clip", runtime: "12:00" }, files: [] }),
    };
  };
  const report = await discoverCandidateReport({ category: "ocean", startPage: 1, pages: 5, rows: 2, fetchImpl });
  assert.deepEqual(requestedPages, [1, 2, 3]);
  assert.equal(report.pagesScanned, 3);
  assert.equal(report.recordsScanned, 5);
  assert.equal(report.candidates.length, 0);
});


test("retries transient Internet Archive 507 responses and continues when the service recovers", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    if (calls === 1) return { ok: false, status: 507, headers: { get: () => null } };
    return { ok: true, json: async () => ({ response: { numFound: 0, docs: [] } }) };
  };
  const report = await discoverCandidateReport({
    category: "animation",
    pages: 1,
    rows: 10,
    fetchImpl,
    sleepImpl: async () => {},
  });
  assert.equal(calls, 2);
  assert.equal(report.complete, true);
  assert.deepEqual(report.scanErrors, []);
  assert.equal(report.pagesScanned, 1);
  assert.equal(report.candidates.length, 0);
});

test("returns an explicit incomplete report after exhausting retries instead of losing the batch", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return { ok: false, status: 507, headers: { get: () => null } };
  };
  const report = await discoverCandidateReport({
    category: "animation",
    startPage: 1,
    pages: 3,
    rows: 10,
    fetchImpl,
    sleepImpl: async () => {},
  });
  assert.equal(calls, 4);
  assert.equal(report.complete, false);
  assert.equal(report.pagesScanned, 1);
  assert.equal(report.scanErrors.length, 1);
  assert.match(report.scanErrors[0].message, /HTTP 507/);
  assert.equal(report.candidates.length, 0);
});
