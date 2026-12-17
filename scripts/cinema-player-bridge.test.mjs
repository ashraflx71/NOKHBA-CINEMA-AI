import test from "node:test";
import assert from "node:assert/strict";
import { getArchiveEmbedUrl } from "../cinema-player-bridge.mjs";

test("builds an Archive embed URL only for a valid identifier and allowed license", () => {
  assert.equal(
    getArchiveEmbedUrl({
      identifier: "sample.film_2024",
      license: "https://creativecommons.org/licenses/by/4.0/"
    }),
    "https://archive.org/embed/sample.film_2024"
  );
});

test("rejects missing, malformed, or unsafe identifiers", () => {
  for (const identifier of ["", "../private", "film/name", "film?redirect=evil", "x".repeat(121), null]) {
    assert.equal(getArchiveEmbedUrl({
      identifier,
      license: "https://creativecommons.org/licenses/by/4.0/"
    }), null);
  }
});

test("rejects noncommercial and unverified license URLs", () => {
  for (const license of [
    "https://creativecommons.org/licenses/by-nc/4.0/",
    "https://creativecommons.org/licenses/by-nc-sa/4.0/",
    "https://evil.example/licenses/by/4.0/",
    "not a license",
    null
  ]) {
    assert.equal(getArchiveEmbedUrl({ identifier: "sample-film", license }), null);
  }
});

test("rejects non-object selections", () => {
  assert.equal(getArchiveEmbedUrl(null), null);
  assert.equal(getArchiveEmbedUrl("sample-film"), null);
});
