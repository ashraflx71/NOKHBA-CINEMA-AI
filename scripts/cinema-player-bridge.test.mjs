import test from "node:test";
import assert from "node:assert/strict";
import {
  getArchiveEmbedUrl,
  getCinemaEmbedUrl,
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

test("rejects missing, malformed, or unsafe Archive identifiers", () => {
  for (const identifier of ["", "../private", "film/name", "film?redirect=evil", "x".repeat(121), null]) {
    assert.equal(getArchiveEmbedUrl({
      identifier,
      license: "https://creativecommons.org/licenses/by/4.0/"
    }), null);
  }
});

test("rejects noncommercial and unverified Archive license URLs", () => {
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

test("rejects non-object selections and unknown providers", () => {
  assert.equal(getCinemaEmbedUrl(null), null);
  assert.equal(getCinemaEmbedUrl("sample-film"), null);
  assert.equal(getCinemaEmbedUrl({ provider: "other", identifier: "sample-film", license: "https://creativecommons.org/licenses/by/4.0/" }), null);
});

test("maps the reviewed Spring film to its fixed Wikimedia Commons player", () => {
  assert.equal(
    getCinemaEmbedUrl({
      provider: "commons",
      identifier: "Spring_-_Blender_Open_Movie.webm",
      license: "https://creativecommons.org/licenses/by/4.0/"
    }),
    "https://commons.wikimedia.org/wiki/File:Spring_-_Blender_Open_Movie.webm?embedplayer=yes"
  );
});

test("rejects unapproved Commons filenames and altered license claims", () => {
  assert.equal(getCinemaEmbedUrl({
    provider: "commons",
    identifier: "another-film.webm",
    license: "https://creativecommons.org/licenses/by/4.0/"
  }), null);
  assert.equal(getCinemaEmbedUrl({
    provider: "commons",
    identifier: "Spring_-_Blender_Open_Movie.webm",
    license: "https://creativecommons.org/licenses/by/3.0/"
  }), null);
});

test("updates the homepage player only after revalidating the stored Archive selection", () => {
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

test("updates the homepage player with the fixed Commons Spring selection", () => {
  const iframe = { src: "https://archive.org/default", title: "default" };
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
      provider: "commons",
      identifier: "Spring_-_Blender_Open_Movie.webm",
      title: "Spring",
      license: "https://creativecommons.org/licenses/by/4.0/"
    })
  };

  initCinemaPlayerBridge({ documentRef, storage });

  assert.equal(iframe.src, "https://commons.wikimedia.org/wiki/File:Spring_-_Blender_Open_Movie.webm?embedplayer=yes");
  assert.equal(heading.textContent, "Spring");
  assert.match(description.textContent, /6 سنوات/);
  assert.match(rights.textContent, /CC BY 4.0/);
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
