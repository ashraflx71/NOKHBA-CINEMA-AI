import test from "node:test";
import assert from "node:assert/strict";
import {
  getArchiveEmbedUrl,
  initCinemaPlayerBridge
} from "../cinema-player-bridge.mjs";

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

test("updates the homepage player only after revalidating the stored selection", () => {
  const iframe = { src: "https://commons.wikimedia.org/default", title: "default" };
  const heading = { textContent: "Default film" };
  const description = { textContent: "Default description" };
  const rights = { textContent: "Default rights" };
  const elements = new Map([
    ["#watch .player-frame iframe", iframe],
    ["#watch .player-info h3", heading],
    ["#watch .player-info p", description],
    ["#watch .player-info .rights", rights]
  ]);
  const documentRef = { querySelector: selector => elements.get(selector) || null };
  const storage = {
    getItem: () => JSON.stringify({
      identifier: "verified_sample",
      title: "Selected film",
      license: "https://creativecommons.org/licenses/by/4.0/"
    })
  };

  initCinemaPlayerBridge({ documentRef, storage });

  assert.equal(iframe.src, "https://archive.org/embed/verified_sample");
  assert.equal(iframe.title, "مشغّل نخبة — Selected film");
  assert.equal(heading.textContent, "Selected film");
  assert.match(description.textContent, /فحص أولي/);
  assert.match(rights.textContent, /Internet Archive/);
});

test("keeps the default homepage player when stored license data is invalid", () => {
  const iframe = { src: "https://commons.wikimedia.org/default", title: "default" };
  const documentRef = {
    querySelector: selector => selector === "#watch .player-frame iframe" ? iframe : null
  };
  const storage = {
    getItem: () => JSON.stringify({
      identifier: "sample-film",
      license: "https://creativecommons.org/licenses/by-nc/4.0/"
    })
  };

  initCinemaPlayerBridge({ documentRef, storage });
  assert.equal(iframe.src, "https://commons.wikimedia.org/default");
  assert.equal(iframe.title, "default");
});
