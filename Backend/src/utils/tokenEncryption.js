/**
 * Token Encryption Utility
 * AES-256-GCM encryption for OAuth tokens stored in the database.
 * Tokens are stored as "iv:authTag:ciphertext" (all base64).
 */
const crypto = require("crypto");

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

function _getKey() {
  const hex = process.env.TOKEN_ENCRYPTION_KEY || "";
  if (!hex || hex.length < 64) {
    throw new Error(
      "TOKEN_ENCRYPTION_KEY is missing or too short. " +
        'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
    );
  }
  return Buffer.from(hex, "hex");
}

/**
 * Encrypt a plaintext string.
 * @param {string} plaintext
 * @returns {string} "iv:authTag:ciphertext" (base64 encoded parts)
 */
function encrypt(plaintext) {
  if (!plaintext) return "";
  const key = _getKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, "utf8", "base64");
  encrypted += cipher.final("base64");

  const authTag = cipher.getAuthTag();

  return [
    iv.toString("base64"),
    authTag.toString("base64"),
    encrypted,
  ].join(":");
}

/**
 * Decrypt a previously encrypted string.
 * @param {string} encryptedStr "iv:authTag:ciphertext"
 * @returns {string} plaintext
 */
function decrypt(encryptedStr) {
  if (!encryptedStr) return "";
  const key = _getKey();
  const parts = encryptedStr.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted token format");
  }

  const iv = Buffer.from(parts[0], "base64");
  const authTag = Buffer.from(parts[1], "base64");
  const ciphertext = parts[2];

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(ciphertext, "base64", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}

module.exports = { encrypt, decrypt };
