import crypto from "node:crypto";

const SCRYPT_KEYLEN = 64;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored).split("$");
    if (scheme !== "scrypt" || !salt || !hash) return false;
    const expected = Buffer.from(hash, "hex");
    const actual = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function newToken() {
  return crypto.randomBytes(32).toString("hex");
}

export function makeId(prefix = "") {
  return prefix + crypto.randomBytes(9).toString("hex");
}

/**
 * Accepts either an email address or a mobile number.
 * Returns the normalized value used as the unique account identifier.
 */
export function normalizeIdentifier(input) {
  const raw = String(input || "").trim();
  if (!raw) return { ok: false, error: "Email or mobile number is required." };

  if (raw.includes("@")) {
    const email = raw.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: "Please enter a valid email address." };
    }
    return { ok: true, value: email, type: "email" };
  }

  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 7 || digits.length > 15) {
    return { ok: false, error: "Please enter a valid mobile number (7–15 digits) or an email address." };
  }
  return { ok: true, value: digits, type: "mobile" };
}
