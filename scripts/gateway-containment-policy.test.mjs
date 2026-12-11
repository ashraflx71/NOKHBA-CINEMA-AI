import test from "node:test";
import assert from "node:assert/strict";
import { validateWranglerContainment, validateConnectSrc } from "./gateway-containment-policy.mjs";

const safeConfig = "workers_dev = false\npreview_urls = false\n[vars]\nMODE = \"safe\"\n";

test("accepts explicit top-level false values", () => {
  assert.equal(validateWranglerContainment(safeConfig), true);
});

test("rejects a production table that overrides workers_dev to true", () => {
  assert.throws(() => validateWranglerContainment(
    safeConfig + "[env.production]\nworkers_dev = true\n"
  ), /workers_dev must not be enabled/);
});

test("does not let a nested false value mask an unsafe top-level value", () => {
  assert.throws(() => validateWranglerContainment(
    "workers_dev = true\npreview_urls = false\n[env.production]\nworkers_dev = false\n"
  ), /Top-level workers_dev/);
});

test("rejects non-boolean access settings", () => {
  assert.throws(() => validateWranglerContainment(
    "workers_dev = \"false\"\npreview_urls = false\n"
  ), /Invalid workers_dev boolean/);
});

test("accepts a connect-src policy limited to self", () => {
  assert.equal(validateConnectSrc("/*\n  Content-Security-Policy: default-src 'self'; connect-src 'self'\n"), true);
});

for (const source of ["https:", "*", "https://nokhba-cinema-ai-gateway.ashraflx71.workers.dev", "'self' https:"]) {
  test(`rejects permissive connect-src source ${source}`, () => {
    assert.throws(() => validateConnectSrc(`Content-Security-Policy: default-src 'self'; connect-src ${source}\n`), /only 'self'/);
  });
}

test("rejects missing or ambiguous connect-src directives", () => {
  assert.throws(() => validateConnectSrc("Content-Security-Policy: default-src 'self'\n"), /exactly one explicit/);
  assert.throws(() => validateConnectSrc("Content-Security-Policy: connect-src 'self'; connect-src https:\n"), /exactly one explicit/);
});
