import test from "node:test";
import assert from "node:assert/strict";
import { discoverTunaFisheriesReport } from "./discover-tuna-fisheries-candidates.mjs";

test("searches tuna fishing, fisheries operations, ports, markets, and sustainability", async () => {
  let searchQuery = "";
  const fetchImpl = async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/advancedsearch.php")) {
      searchQuery = url.searchParams.get("q");
      return { ok: true, json: async () => ({ response: { numFound: 1, docs: [{ identifier: "tuna-documentary" }] } }) };
    }
    return {
      ok: true,
      json: async () => ({
        metadata: {
          title: "Tuna Fisheries Documentary",
          description: "Traditional and industrial fishing, port landings, fish markets, and sustainable tuna stocks.",
          runtime: "1:12:00",
          licenseurl: "https://creativecommons.org/licenses/by/4.0/",
        },
        files: [{ name: "documentary.mp4", size: "100000000", format: "MPEG4" }],
      }),
    };
  };
  const report = await discoverTunaFisheriesReport({ pages: 1, rows: 1, fetchImpl });
  for (const term of ["tuna", "fisheries", "fishing", "longline", "purse seine", "fish market", "fish landing", "sustainability", "marine conservation"]) {
    assert.ok(searchQuery.toLowerCase().includes(term), `missing search term: ${term}`);
  }
  assert.equal(report.category, "tuna-fisheries");
  assert.equal(report.candidates.length, 1);
  assert.equal(report.candidates[0].approvedForPublication, false);
  assert.equal(report.candidates[0].contentReviewRequired, true);
});
