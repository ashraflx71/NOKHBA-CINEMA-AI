import { discoverCandidateReport, DISCOVERY_CATEGORIES } from "./discover-archive-feature-candidates.mjs";

const CATEGORY = "tuna-fisheries";
const TUNA_FISHERIES_QUERY = '((subject:documentary OR description:documentary OR title:documentary OR title:tuna OR description:tuna) AND (subject:tuna OR title:tuna OR description:tuna OR subject:fisheries OR subject:fishing OR subject:fishery OR subject:longline OR subject:"purse seine" OR subject:"fishing fleet" OR subject:"fish market" OR subject:"fish landing" OR subject:ports OR subject:sustainability OR subject:"marine conservation" OR title:fisheries OR description:fisheries OR title:"tuna fishing" OR description:"tuna fishing"))';

DISCOVERY_CATEGORIES[CATEGORY] = { query: TUNA_FISHERIES_QUERY };

export async function discoverTunaFisheriesReport(options = {}) {
  return discoverCandidateReport({ ...options, category: CATEGORY });
}

async function main() {
  const args = process.argv.slice(2);
  const value = (name, fallback) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : fallback;
  };
  const startPage = Math.max(1, Number(value("--start-page", "1")) || 1);
  const pages = Math.max(1, Math.min(20, Number(value("--pages", "3")) || 3));
  const rows = Math.max(1, Math.min(100, Number(value("--rows", "100")) || 100));
  const report = await discoverTunaFisheriesReport({
    collection: value("--collection", ""),
    startPage,
    pages,
    rows,
  });
  process.stdout.write(JSON.stringify({
    generatedAt: new Date().toISOString(),
    source: "https://archive.org",
    startPage,
    pages,
    rows,
    rule: "tuna/fisheries topic search + 60+ minutes + downloadable video file; explicit sexual/adult metadata excluded; candidates only; human rights and content review required",
    category: CATEGORY,
    archiveTotalFound: report.totalFound,
    recordsInspected: report.recordsScanned,
    pagesScanned: report.pagesScanned,
    candidateCount: report.candidates.length,
    commerciallyLicensedMetadataCount: report.candidates.filter(item => item.licenseEligible).length,
    rightsDeclarationCount: report.candidates.filter(item => item.rightsDeclaration).length,
    candidates: report.candidates,
  }, null, 2) + String.fromCharCode(10));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(error => {
    process.stderr.write(error.message + String.fromCharCode(10));
    process.exitCode = 1;
  });
}
