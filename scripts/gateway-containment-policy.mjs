function stripTomlComment(line) {
  let quote = null;
  let escaped = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quote === '"' && char === "\\" && !escaped) {
      escaped = true;
      continue;
    }
    if ((char === '"' || char === "'") && !escaped) {
      if (quote === char) quote = null;
      else if (quote === null) quote = char;
    }
    if (char === "#" && quote === null) return line.slice(0, i);
    escaped = false;
  }
  return line;
}

export function validateWranglerContainment(config) {
  let section = "";
  const values = new Map();
  for (const [index, rawLine] of config.split(/\r?\n/).entries()) {
    const line = stripTomlComment(rawLine).trim();
    if (!line) continue;

    const table = line.match(/^\[\[?([^\]]+)\]\]?$/);
    if (table) {
      section = table[1].trim();
      if (!section || line.startsWith("[[") !== line.endsWith("]]")) {
        throw new Error(`Invalid TOML table declaration at line ${index + 1}.`);
      }
      continue;
    }
    if (/^\[/.test(line)) throw new Error(`Invalid TOML table declaration at line ${index + 1}.`);

    const separator = line.indexOf("=");
    if (separator < 0) {
      if (line.startsWith("workers_dev") || line.startsWith("preview_urls")) {
        throw new Error(`Invalid TOML assignment at line ${index + 1}.`);
      }
      continue;
    }
    const key = line.slice(0, separator).trim();
    const rawValue = line.slice(separator + 1).trim();

    // Dotted TOML keys and inline tables can express environment overrides
    // without appearing as a simple assignment in the current table. Fail
    // closed rather than attempting to partially interpret those structures.
    const finalDottedSegment = key.split(".").at(-1)?.trim().replace(/^['"]|['"]$/g, "");
    if (key.includes(".") && ["workers_dev", "preview_urls"].includes(finalDottedSegment)) {
      throw new Error(`Dotted ${finalDottedSegment} settings are not allowed at line ${index + 1}.`);
    }
    if (/^\s*[{]/.test(rawValue) && /(?:^|[,\s{])(?:[A-Za-z0-9_-]+\.)*(?:"workers_dev"|\x27workers_dev\x27|workers_dev|"preview_urls"|\x27preview_urls\x27|preview_urls)\s*=/.test(rawValue)) {
      throw new Error(`Inline-table access settings are not allowed at line ${index + 1}.`);
    }

    const quotedContainmentKey = key.match(/^(?:'(workers_dev|preview_urls)'|"((?:workers_dev|preview_urls))")$/);
    if (!/^[A-Za-z0-9_-]+$/.test(key) && !quotedContainmentKey) {
      if (key === "workers_dev" || key === "preview_urls") {
        throw new Error(`Invalid TOML assignment at line ${index + 1}.`);
      }
      continue;
    }
    const normalizedKey = quotedContainmentKey ? (quotedContainmentKey[1] || quotedContainmentKey[2]) : key;
    if (!["workers_dev", "preview_urls"].includes(normalizedKey)) continue;
    if (rawValue !== "true" && rawValue !== "false") {
      throw new Error(`Invalid ${normalizedKey} boolean at line ${index + 1}.`);
    }
    const scopedKey = `${section}::${normalizedKey}`;
    if (values.has(scopedKey)) {
      throw new Error(`Duplicate ${key} setting in ${section || "the top-level table"}.`);
    }
    values.set(scopedKey, rawValue === "true");
  }

  for (const key of ["workers_dev", "preview_urls"]) {
    if (values.get(`::${key}`) !== false) {
      throw new Error(`Top-level ${key} must be explicitly false.`);
    }
  }
  for (const [scopedKey, value] of values) {
    const separator = scopedKey.lastIndexOf("::");
    const sectionName = scopedKey.slice(0, separator);
    const key = scopedKey.slice(separator + 2);
    if (sectionName && value === true) {
      throw new Error(`${key} must not be enabled in [${sectionName}].`);
    }
  }
  return true;
}

export function validateConnectSrc(headersFile) {
  let currentPath = null;
  let wildcardBlocks = 0;
  const policies = [];

  for (const rawLine of headersFile.split(/\r?\n/)) {
    if (!rawLine.trim() || /^\s*#/.test(rawLine)) continue;
    if (!/^\s/.test(rawLine)) {
      currentPath = rawLine.trim();
      if (currentPath === "/*") wildcardBlocks += 1;
      continue;
    }

    const header = rawLine.trim();
    if (/^!\s*Content-Security-Policy\b/i.test(header)) {
      throw new Error("Content-Security-Policy removal is not allowed while gateway containment is required.");
    }
    const cspPrefix = "Content-Security-Policy:";
    if (header.slice(0, cspPrefix.length).toLowerCase() === cspPrefix.toLowerCase()) {
      if (currentPath !== "/*") {
        throw new Error("Content-Security-Policy must be defined only in the global /* header block.");
      }
      const policy = header.slice(cspPrefix.length).trim();
      if (!policy) throw new Error("Content-Security-Policy must not be empty.");
      policies.push(policy);
    }
  }

  if (wildcardBlocks !== 1 || policies.length !== 1) {
    throw new Error("Exactly one global /* block with one Content-Security-Policy header is required.");
  }
  const directives = policies[0].split(";").map((part) => part.trim()).filter(Boolean);
  const connectDirectives = directives.filter((part) => /^connect-src(?:\s|$)/i.test(part));
  if (connectDirectives.length !== 1) {
    throw new Error("CSP must contain exactly one explicit connect-src directive.");
  }
  const sources = connectDirectives[0].split(/\s+/).slice(1);
  if (sources.length !== 1 || sources[0] !== "'self'") {
    throw new Error("CSP connect-src must allow only 'self' while the gateway is contained.");
  }
  return true;
}
