import test from "node:test";
import assert from "node:assert/strict";
import { isCommerciallyShareableLicense } from "../license-policy.mjs";

test("allows recognized commercial Creative Commons licenses", () => {
  for (const url of [
    "https://creativecommons.org/licenses/by/4.0/",
    "https://creativecommons.org/licenses/by-sa/4.0/",
    "https://creativecommons.org/licenses/by-nd/4.0/",
    "https://creativecommons.org/publicdomain/zero/1.0/",
    "https://creativecommons.org/publicdomain/mark/1.0/"
  ]) assert.equal(isCommerciallyShareableLicense(url), true, url);
});

test("blocks noncommercial, unknown, and malformed license URLs", () => {
  for (const url of [
    "https://creativecommons.org/licenses/by-nc/4.0/",
    "https://creativecommons.org/licenses/by-nc-sa/4.0/",
    "https://creativecommons.org/licenses/by-nc-nd/4.0/",
    "https://creativecommons.org/licenses/unknown/4.0/",
    "http://creativecommons.org/licenses/by/4.0/",
    "not a URL",
    "",
    null
  ]) assert.equal(isCommerciallyShareableLicense(url), false, String(url));
});

test("does not trust a Creative Commons-looking path on another host", () => {
  assert.equal(
    isCommerciallyShareableLicense("https://evil.example/creativecommons.org/licenses/by/4.0/"),
    false
  );
  assert.equal(
    isCommerciallyShareableLicense("https://creativecommons.org.evil.example/licenses/by/4.0/"),
    false
  );
});

test("rejects credentialed, ported, queried, or fragment-modified URLs", () => {
  for (const url of [
    "https://user@creativecommons.org/licenses/by/4.0/",
    "https://creativecommons.org:444/licenses/by/4.0/",
    "https://creativecommons.org/licenses/by/4.0/?redirect=evil",
    "https://creativecommons.org/licenses/by/4.0/#fragment"
  ]) assert.equal(isCommerciallyShareableLicense(url), false, url);
});
