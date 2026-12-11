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

for (const key of ["workers_dev", "'workers_dev'", '"workers_dev"']) {
  test(`rejects an enabled production workers_dev key written as ${key}`, () => {
    assert.throws(() => validateWranglerContainment(
      safeConfig + "[env.production]\n" + key + " = true\n"
    ), /workers_dev must not be enabled/);
  });
}

for (const key of ["preview_urls", "'preview_urls'", '"preview_urls"']) {
  test(`rejects an enabled production preview_urls key written as ${key}`, () => {
    assert.throws(() => validateWranglerContainment(
      safeConfig + "[env.production]\n" + key + " = true\n"
    ), /preview_urls must not be enabled/);
  });
}

test("does not let a nested false value mask an unsafe top-level value", () => {
  assert.throws(() => validateWranglerContainment(
    "workers_dev = true\npreview_urls = false\n[env.production]\nworkers_dev = false\n"
  ), /Top-level workers_dev/);
});

test("rejects a nested false value when the top-level workers_dev is absent", () => {
  assert.throws(() => validateWranglerContainment(
    "preview_urls = false\n[env.production]\nworkers_dev = false\n"
  ), /Top-level workers_dev/);
});

test("rejects an enabled preview_urls override in a named environment", () => {
  assert.throws(() => validateWranglerContainment(
    safeConfig + "[env.production]\npreview_urls = true\n"
  ), /preview_urls must not be enabled/);
});

test("rejects non-boolean access settings", () => {
  assert.throws(() => validateWranglerContainment(
    "workers_dev = \"false\"\npreview_urls = false\n"
  ), /Invalid workers_dev boolean/);
});

test("rejects duplicate access settings in the same TOML table", () => {
  assert.throws(() => validateWranglerContainment(
    "workers_dev = false\nworkers_dev = true\npreview_urls = false\n"
  ), /Duplicate workers_dev/);
});

test("rejects dotted environment overrides", () => {
  assert.throws(() => validateWranglerContainment(
    safeConfig + "env.production.workers_dev = true\n"
  ), /Dotted workers_dev settings are not allowed/);
  assert.throws(() => validateWranglerContainment(
    safeConfig + "env.production.preview_urls = true\n"
  ), /Dotted preview_urls settings are not allowed/);
});

test("rejects inline-table environment overrides", () => {
  assert.throws(() => validateWranglerContainment(
    safeConfig + "env = { production = { workers_dev = true } }\n"
  ), /Inline-table access settings are not allowed/);
});

test("rejects quoted containment keys inside nested inline environment tables", () => {
  for (const key of ['"workers_dev"', "'workers_dev'", '"preview_urls"', "'preview_urls'"]) {
    assert.throws(() => validateWranglerContainment(
      safeConfig + `env = { production = { ${key} = true } }\n`
    ), /Inline-table access settings are not allowed/);
  }
});
test("does not treat braces inside a quoted string as an inline table", () => {\n  assert.equal(validateWranglerContainment(\n    safeConfig + "HELP = '{ \\\"workers_dev\\\" = true }'\\n"\n  ), true);\n});\n\ntest("accepts a connect-src policy limited to self in the global block", () => {
  assert.equal(validateConnectSrc("/*\n  Content-Security-Policy: default-src 'self'; connect-src 'self'\n"), true);
});

for (const source of ["https:", "*", "https://nokhba-cinema-ai-gateway.ashraflx71.workers.dev", "'self' https:"]) {
  test(`rejects permissive connect-src source ${source}`, () => {
    assert.throws(() => validateConnectSrc(`/*\n  Content-Security-Policy: default-src 'self'; connect-src ${source}\n`), /only 'self'/);
  });
}

test("rejects missing or ambiguous connect-src directives", () => {
  assert.throws(() => validateConnectSrc("/*\n  Content-Security-Policy: default-src 'self'\n"), /exactly one explicit/);
  assert.throws(() => validateConnectSrc("/*\n  Content-Security-Policy: connect-src 'self'; connect-src https:\n"), /exactly one explicit/);
});

test("rejects an explicit CSP removal rule", () => {
  assert.throws(() => validateConnectSrc(
    "/*\n  Content-Security-Policy: default-src 'self'; connect-src 'self'\n/*\n  ! Content-Security-Policy\n"
  ), /removal is not allowed/);
});

test("rejects a CSP override scoped to a narrower path", () => {
  assert.throws(() => validateConnectSrc(
    "/*\n  Content-Security-Policy: default-src 'self'; connect-src 'self'\n/studio.html\n  Content-Security-Policy: default-src *; connect-src https:\n"
  ), /only in the global/);
});

test("rejects a missing global header block", () => {
  assert.throws(() => validateConnectSrc(
    "/studio.html\n  Content-Security-Policy: default-src 'self'; connect-src 'self'\n"
  ), /global/);
});

test("rejects dotted access keys inside inline environment tables", () => {
  for (const key of ["workers_dev", "preview_urls"]) {
    assert.throws(() => validateWranglerContainment(
      safeConfig + `env = { production.${key} = true }\\n`
    ), /Inline-table access settings are not allowed/);
  }
});

test("rejects nested access keys inside inline environment tables", () => {
  for (const key of ["workers_dev", "preview_urls"]) {
    assert.throws(() => validateWranglerContainment(
      safeConfig + `env = { production = { ${key} = true } }\n`
    ), /Inline-table access settings are not allowed/);
  }
});
