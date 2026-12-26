import fs from "node:fs";

export const DAILY_DISCOVERY_CATEGORIES = [
  "feature-films",
  "wildlife",
  "ocean",
  "action-adventure",
  "animation",
  "wildlife",
  "ocean",
  "arabic-films",
  "family-animation",
  "true-stories",
  "wildlife",
  "ocean",
  "survival",
  "environment",
  "history",
  "science",
  "tuna-fisheries",
  "universe-nature",
  "agriculture-food",
];

export const DISCOVERY_BASELINE_UTC = "2026-12-25";

function utcDayNumber(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid discovery date");
  return Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000);
}

export function getDailyDiscoveryWindow(now = new Date()) {
  const dayIndex = Math.max(0, utcDayNumber(now) - utcDayNumber(`${DISCOVERY_BASELINE_UTC}T00:00:00Z`));
  return {
    dayIndex,
    category: DAILY_DISCOVERY_CATEGORIES[dayIndex % DAILY_DISCOVERY_CATEGORIES.length],
    startPage: Math.floor(dayIndex / DAILY_DISCOVERY_CATEGORIES.length) * 20 + 1,
  };
}

export function resolveDiscoveryWindow({ category = "auto", startPage = "", now = new Date() } = {}) {
  const requestedCategory = category || "auto";
  let resolved;
  if (requestedCategory === "auto") {
    resolved = getDailyDiscoveryWindow(now);
  } else {
    const allowed = new Set(["all", "feature-films", "action-adventure", "animation", "arabic-films", "family-animation", "wildlife", "ocean", "true-stories", "survival", "environment", "history", "science", "tuna-fisheries", "universe-nature", "agriculture-food"]);
    if (!allowed.has(requestedCategory)) throw new Error(`Unsupported discovery category: ${requestedCategory}`);
    resolved = { category: requestedCategory, startPage: 1, dayIndex: null };
  }
  if (startPage !== "" && startPage !== undefined && startPage !== null) {
    const raw = String(startPage);
    if (!/^[1-9][0-9]{0,5}$/.test(raw)) {
      throw new Error("start_page must be a positive integer no greater than 999999");
    }
    resolved.startPage = Number(raw);
  }
  return resolved;
}

function main() {
  const args = process.argv.slice(2);
  const value = (name, fallback) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : fallback;
  };
  const resolved = resolveDiscoveryWindow({
    category: process.env.REQUESTED_CATEGORY || value("--category", "auto"),
    startPage: process.env.REQUESTED_START_PAGE ?? value("--start-page", ""),
  });
  const output = `category=${resolved.category}\nstart_page=${resolved.startPage}\n`;
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, output);
  else process.stdout.write(output);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
