/** In-memory OTP store for password reset (single-node; restart clears OTPs). */

const TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

/** @type {Map<string, { hash: string, expires: number, lastSent: number, attempts: number }>} */
const store = new Map();

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function cleanup() {
  const now = Date.now();
  for (const [k, v] of store.entries()) {
    if (v.expires < now) store.delete(k);
  }
}

function setOtp(email, otpPlain) {
  cleanup();
  const key = normalizeEmail(email);
  const prev = store.get(key);
  const now = Date.now();
  if (prev && prev.lastSent && now - prev.lastSent < RESEND_COOLDOWN_MS) {
    const wait = Math.ceil((RESEND_COOLDOWN_MS - (now - prev.lastSent)) / 1000);
    return { ok: false, code: "COOLDOWN", waitSeconds: wait };
  }
  const crypto = require("crypto");
  const hash = crypto.createHash("sha256").update(`${key}:${otpPlain}`).digest("hex");
  store.set(key, {
    hash,
    expires: now + TTL_MS,
    lastSent: now,
    attempts: 0,
  });
  return { ok: true };
}

function verifyAndConsume(email, otpPlain) {
  cleanup();
  const key = normalizeEmail(email);
  const rec = store.get(key);
  if (!rec || Date.now() > rec.expires) {
    store.delete(key);
    return { ok: false, reason: "INVALID_OR_EXPIRED" };
  }
  if (rec.attempts >= MAX_ATTEMPTS) {
    store.delete(key);
    return { ok: false, reason: "TOO_MANY_ATTEMPTS" };
  }
  rec.attempts += 1;
  const crypto = require("crypto");
  const hash = crypto.createHash("sha256").update(`${key}:${String(otpPlain).trim()}`).digest("hex");
  if (hash !== rec.hash) {
    return { ok: false, reason: "WRONG_OTP" };
  }
  store.delete(key);
  return { ok: true };
}

module.exports = { setOtp, verifyAndConsume, normalizeEmail };
