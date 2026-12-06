import test from "node:test";
import assert from "node:assert/strict";
import { validateSourceLedger, validateAssetLedger, validateProvenanceLedger, summarizeProvenance } from "./provenance-ledger.mjs";

const source = () => ({
  title: "Official reference",
  url: "https://example.org/source",
  publisher: "Example Institution",
  accessedAt: "2026-12-04",
  supports: ["A clearly stated fact."]
});

const original = () => ({
  assetId: "asset-001",
  kind: "image",
  origin: "original",
  rightsStatus: "verified",
  rightsBasis: "original-created",
  creator: "NOKHBA CINEMA team",
  evidenceNote: "Created in-house; creation record reviewed."
});

test("accepts a complete HTTPS source record", () => {
  assert.deepEqual(validateSourceLedger([source()]), []);
});

test("rejects insecure, incomplete, and impossible-date source records", () => {
  const invalid = { ...source(), url: "http://example.org/source", supports: [""], accessedAt: "2026-02-31" };
  assert.ok(validateSourceLedger([invalid]).length >= 3);
  assert.ok(validateSourceLedger([{ ...source(), supports: [] }]).some(error => error.includes("دعم")));
});

test("accepts an original asset with a recorded rights review", () => {
  assert.deepEqual(validateAssetLedger([original()]), []);
});

test("does not allow verified rights without a declared basis and evidence", () => {
  const invalid = { assetId: "asset-002", kind: "video", origin: "licensed", rightsStatus: "verified" };
  const errors = validateAssetLedger([invalid]);
  assert.ok(errors.some(error => error.includes("أساس الإثبات")));
  assert.ok(errors.some(error => error.includes("دليل مراجعة الحقوق")));
});

test("requires license name and evidence URL for a verified licensed asset", () => {
  const invalid = { assetId: "asset-003", kind: "audio", origin: "licensed", rightsStatus: "verified", rightsBasis: "license-grant", evidenceNote: "Checked" };
  assert.ok(validateAssetLedger([invalid]).some(error => error.includes("اسم الترخيص")));
});

test("rejects whitespace-only optional creator metadata while allowing an empty draft field", () => {
  const pending = { assetId: "asset-pending", kind: "image", origin: "original", rightsStatus: "pending" };
  assert.deepEqual(validateAssetLedger([{ ...pending, creator: "" }]), []);
  assert.ok(validateAssetLedger([{ ...pending, creator: "   " }]).some(error => error.includes("المنشئ")));
});

test("accepts empty optional source and evidence URLs like the runtime validator", () => {
  const pending = { assetId: "asset-empty-urls", kind: "image", origin: "original", rightsStatus: "pending", sourceUrl: "", evidenceUrl: "" };
  assert.deepEqual(validateAssetLedger([pending]), []);
});

test("rejects duplicate asset IDs and non-HTTPS evidence links", () => {
  const item = original();
  const invalid = [{ ...item }, { ...item, sourceUrl: "http://unsafe.example" }];
  const errors = validateAssetLedger(invalid);
  assert.ok(errors.some(error => error.includes("لا يتكرر")));
  assert.ok(errors.some(error => error.includes("HTTPS")));
});

test("summarizes rights states and keeps pending assets out of production-ready status", () => {
  const summary = summarizeProvenance({ sourceLedger: [source()], assetLedger: [original(), { assetId: "asset-004", kind: "video", origin: "user-provided", rightsStatus: "pending" }] });
  assert.equal(summary.sourceCount, 1);
  assert.equal(summary.assetCount, 2);
  assert.equal(summary.rights.verified, 1);
  assert.equal(summary.rights.pending, 1);
  assert.equal(summary.readyForProductionReview, false);
});

test("combined validation returns source and asset issues", () => {
  assert.ok(validateProvenanceLedger({ sourceLedger: [{},], assetLedger: [{},] }).length >= 4);
});

import { readFileSync } from "node:fs";

test("JSON schema applies evidence and rights-basis requirements only to verified assets", () => {
  const schema = JSON.parse(readFileSync(new URL("./production-job.schema.json", import.meta.url), "utf8"));
  const rules = schema.properties.assetLedger.items.allOf;
  for (const index of [2, 3, 4, 5]) {
    assert.equal(rules[index].if.properties.rightsStatus.const, "verified");
    assert.ok(rules[index].if.required.includes("rightsStatus"));
    assert.ok(rules[index].if.required.includes("rightsBasis"));
  }
  assert.equal(rules[0].then.properties.evidenceNote.minLength, 1);
  assert.equal(rules[1].then.properties.evidenceNote.minLength, 1);
  assert.equal(rules[2].then.properties.creator.minLength, 1);
  assert.equal(rules[4].then.properties.license.minLength, 1);
});

test("JSON schema restricts provenance source and asset evidence URLs to HTTPS like the runtime validator", () => {
  const schema = JSON.parse(readFileSync(new URL("./production-job.schema.json", import.meta.url), "utf8"));
  assert.equal(schema.properties.sourceLedger.items.properties.url.pattern, "^https://\\S+$");
  const assetProperties = schema.properties.assetLedger.items.properties;
  assert.deepEqual(assetProperties.sourceUrl.anyOf[0], { const: "" });
  assert.equal(assetProperties.sourceUrl.anyOf[1].pattern, "^https://\\S+$");
  assert.deepEqual(assetProperties.evidenceUrl.anyOf[0], { const: "" });
  assert.deepEqual(assetProperties.sourceUrl.anyOf[1], { type: "null" });
  assert.deepEqual(assetProperties.evidenceUrl.anyOf[1], { type: "null" });
  assert.equal(assetProperties.sourceUrl.anyOf[2].pattern, "^https://\\S+$");
  assert.equal(assetProperties.evidenceUrl.anyOf[2].pattern, "^https://\\S+$");
  assert.equal(assetProperties.assetId.pattern, "\\S");
  for (const key of ["license", "creator", "evidenceNote", "attribution"]) {
    assert.equal(assetProperties[key].pattern, "^$|\\S");
  }
  const sourceProperties = schema.properties.sourceLedger.items.properties;
  for (const key of ["title", "publisher"]) assert.equal(sourceProperties[key].pattern, "\\S");
  assert.equal(sourceProperties.supports.items.pattern, "\\S");
  for (const key of ["jobId", "projectId", "brief", "audience"]) {
    assert.equal(schema.properties[key].pattern, "\\S");
  }
  for (const key of ["provider", "model"]) {
    assert.equal(schema.properties.providerPlan.items.properties[key].pattern, "\\S");
  }
});
