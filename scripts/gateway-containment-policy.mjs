export function validateWranglerContainment(config) {
  let section = "";
  const root = new Map();
  const scoped = [];
  for (const [index, rawLine] of config.split(/\r?\n/).entries()) {
    const line = rawLine.replace(/\s+#.*$/, "").trim();
    if (!line || line.startsWith("#")) continue;
    const table = line.match(/^\[([^\]]+)\]$/);
    if (table) {
      section = table[1].trim();
      continue;
    }
    const assignment = line.match(/^(workers_dev|preview_urls)\s*=\s*(.+)$/);
    if (!assignment) continue;
    const value = assignment[2].trim();
    if (value !== "true" && value !== "false") {
      throw new Error(`Invalid ${assignment[1]} boolean at line ${index + 1}.`);
    }
    const entry = { key: assignment[1], value: value === "true", section };
    if (!section) root.set(entry.key, entry.value);
    else scoped.push(entry);
  }
  for (const key of ["workers_dev", "preview_urls"]) {
    if (root.get(key) !== false) {
      throw new Error(`Top-level ${key} must be explicitly false.`);
    }
  }
  const unsafeOverride = scoped.find(({ value }) => value === true);
  if (unsafeOverride) {
    throw new Error(`${unsafeOverride.key} must not be enabled in [${unsafeOverride.section}].`);
  }
  return true;
}

export function validateConnectSrc(headersFile) {
  const policies = headersFile.split(/\r?\n/)
    .map((line) => line.match(/^\s*Content-Security-Policy:\s*(.+)$/i)?.[1])
    .filter(Boolean);
  if (!policies.length) throw new Error("A Content-Security-Policy header is required.");
  for (const policy of policies) {
    const directives = policy.split(";").map((part) => part.trim()).filter(Boolean);
    const connectDirectives = directives.filter((part) => /^connect-src(?:\s|$)/i.test(part));
    if (connectDirectives.length !== 1) {
      throw new Error("CSP must contain exactly one explicit connect-src directive.");
    }
    const sources = connectDirectives[0].split(/\s+/).slice(1);
    if (sources.length !== 1 || sources[0] !== "'self'") {
      throw new Error("CSP connect-src must allow only 'self' while the gateway is contained.");
    }
  }
  return true;
}
