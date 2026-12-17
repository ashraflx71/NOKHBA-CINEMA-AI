const ALLOWED_LICENSE_PATHS = [
  /^\/licenses\/(?:by|by-sa|by-nd)\/(?:1\.0|2\.0|2\.5|3\.0|4\.0)$/,
  /^\/publicdomain\/zero\/1\.0$/,
  /^\/publicdomain\/mark\/1\.0$/
];

export function isCommerciallyShareableLicense(value) {
  if (typeof value !== "string" || value.length > 500) return false;

  try {
    const license = new URL(value);
    if (
      license.protocol !== "https:" ||
      license.hostname !== "creativecommons.org" ||
      license.username ||
      license.password ||
      license.port ||
      license.search ||
      license.hash
    ) return false;

    const path = license.pathname.replace(/\/+$/, "");
    return ALLOWED_LICENSE_PATHS.some(pattern => pattern.test(path));
  } catch {
    return false;
  }
}
