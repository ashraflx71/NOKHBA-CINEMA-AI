import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const page = readFileSync(new URL("../storyboard.html", import.meta.url), "utf8");
const studio = readFileSync(new URL("../studio.html", import.meta.url), "utf8");

test("storyboard editor exposes project, scene, source, and asset controls", () => {
  for (const id of ["title", "brief", "duration", "count", "scenes", "prepare", "build", "result", "download", "copy", "save", "sourceTitle", "sourceUrl", "sourceSupports", "assetId", "assetRights", "assetEvidenceNote", "addSource", "addAsset", "ledgerSummary"]) {
    assert.match(page, new RegExp('id="' + id + '"'));
  }
  assert.match(page, /\.\/production\/production-jobs\.mjs/);
  assert.match(page, /\.\/production\/storyboard-engine\.mjs/);
  assert.match(page, /\.\/production\/provenance-ledger\.mjs/);
  assert.match(studio, /href="storyboard\.html"/);
});

test("embedded storyboard module has valid JavaScript syntax", () => {
  const match = page.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(match, "Expected one module script in storyboard.html");
  const checked = spawnSync(process.execPath, ["--check", "--input-type=module"], {
    input: match[1],
    encoding: "utf8"
  });
  assert.equal(checked.status, 0, checked.stderr || checked.stdout);
});

test("storyboard editor does not add provider calls or secret fields", () => {
  assert.doesNotMatch(page, /fetch\s*\(|XMLHttpRequest|Authorization\s*:|api[_-]?key|password/i);
  assert.match(page, /حفظ المسودة على هذا الجهاز/);
  assert.match(page, /لا تولّد صورًا أو صوتًا أو فيديو/);
  assert.match(page, /لا يصدر شهادة قانونية/);
  assert.match(page, /function invalidateExport/);
  assert.match(page, /function resetAssetEditor/);
  assert.match(page, /function resetSourceEditor/);
  assert.match(page, /editingSourceIndex/);
  assert.match(page, /تصحيح المصدر/);
  assert.match(page, /لا يمكن إنشاء المخطط أثناء تعديل سجل الحقوق أو المصادر/);
  assert.match(page, /تاريخ الاطلاع: \"\+source\.accessedAt/);
  assert.match(page, /أساس الحقوق: \"\+\(asset\.rightsBasis/);
  assert.match(page, /editingAssetIndex/);
  assert.match(page, /يجري تعديل سجل الحقوق\. أعد إنشاء المخطط بعد حفظ التعديل/);
  assert.match(page, /else if\(editingAssetIndex>index\)editingAssetIndex--/);
  assert.match(page, /id="savedDrafts"/);
  assert.match(page, /function renderSavedDrafts/);
  assert.ok(page.includes("split(/\\r?\\n/)"));
  assert.match(page, /lastTitle=title/);
  assert.match(page, /sourceLedger.length=0;assetLedger.length=0/);
  assert.match(page, /typeof item\.title===\"string\"&&item\.title\.trim\(\)\?item\.title\.trim\(\):\"مسودة بلا عنوان\"/);
  assert.match(page, /الإسناد:/);
  assert.match(page, /ملاحظات الإثبات:/);
});

test("saved draft discovery isolates malformed records and legacy data", () => {
  assert.match(page, /try\{const raw=localStorage\.getItem\(key\);if\(!raw\)continue;const item=JSON\.parse\(raw\);if\(item&&typeof item\.markdown==="string"\)drafts\.push\(\{\.\.\.item,title:typeof item\.title==="string"&&item\.title\.trim\(\)\?item\.title\.trim\(\):"مسودة بلا عنوان"\}\);\}catch\{continue;\}/);
  assert.match(page, /try\{const legacyRaw=localStorage\.getItem\("nokhba_cinema_storyboards"\);const legacy=legacyRaw\?JSON\.parse\(legacyRaw\):\[\];/);
  assert.match(page, /catch\{\}return drafts\.sort/);
});

test("saving distinguishes a successful write from a failed draft-list refresh", () => {
  assert.match(page, /if\(renderSavedDrafts\(\)\)status\("resultStatus","حُفظت المسودة على هذا الجهاز فقط\.","ok"\);else status\("resultStatus","حُفظت المسودة، لكن تعذر تحديث قائمة المسودات/);
  assert.match(page, /return false;\}if\(!drafts\.length\)/);
  assert.match(page, /host\.append\(row\);\}return true;\}/);
});
