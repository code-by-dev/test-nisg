const crypto = require("crypto");

function slugifyFirm(name) {
  return String(name || "vendor")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 14) || "vendor";
}

function generatePortalPassword(length = 10) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let password = "";
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i += 1) {
    password += chars[bytes[i] % chars.length];
  }
  return password;
}

/** Login username derived from firm / service provider name */
function buildPortalUsername(vendor) {
  const firm = String(vendor.firmServiceProvider || "").trim().toLowerCase();
  const username = firm
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, 48);

  return username || slugifyFirm(vendor.firmServiceProvider);
}

module.exports = {
  slugifyFirm,
  generatePortalPassword,
  buildPortalUsername,
};
