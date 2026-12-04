import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual
} from "node:crypto";

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 6;

function readBase64Key(name, expectedBytes = 32) {
  const raw = process.env[name];
  if (!raw) throw new Error(name + " is not configured");
  const key = Buffer.from(raw, "base64");
  if (key.length !== expectedBytes || key.toString("base64").replace(/=+$/, "") !== raw.replace(/=+$/, "")) {
    throw new Error(name + " must be base64-encoded " + expectedBytes + "-byte key material");
  }
  return key;
}

export function normalizePhoneE164(value) {
  if (typeof value !== "string") throw new TypeError("Phone number must be a string");
  const phone = value.trim();
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    throw new Error("Phone number must be in E.164 format");
  }
  return phone;
}

export function phoneIdentityHmac(phone, key = readBase64Key("ALPINOSS_PHONE_HMAC_KEY")) {
  const normalized = normalizePhoneE164(phone);
  return createHmac("sha256", key).update("alpinoss-phone-v1:").update(normalized).digest("hex");
}

export function encryptPhone(phone, key = readBase64Key("ALPINOSS_PHONE_ENCRYPTION_KEY")) {
  const normalized = normalizePhoneE164(phone);
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from("ALPINOSS:phone:v1"));
  const ciphertext = Buffer.concat([cipher.update(normalized, "utf8"), cipher.final()]);
  return {
    ciphertext: Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]),
    keyVersion: 1
  };
}

export function decryptPhone(payload, key = readBase64Key("ALPINOSS_PHONE_ENCRYPTION_KEY")) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  if (data.length < 29) throw new Error("Encrypted phone payload is invalid");
  const nonce = data.subarray(0, 12);
  const tag = data.subarray(12, 28);
  const ciphertext = data.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAAD(Buffer.from("ALPINOSS:phone:v1"));
  decipher.setAuthTag(tag);
  const value = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  return normalizePhoneE164(value);
}

export function createPhoneOtp(now = Date.now(), key = readBase64Key("ALPINOSS_OTP_PEPPER")) {
  const code = String(randomBytes(4).readUInt32BE(0) % 1_000_000).padStart(6, "0");
  const challengeId = randomBytes(16).toString("hex");
  const expiresAt = new Date(now + OTP_TTL_MS);
  return {
    challengeId,
    code,
    expiresAt,
    otpHash: hashPhoneOtp(challengeId, code, key)
  };
}

export function hashPhoneOtp(challengeId, code, key = readBase64Key("ALPINOSS_OTP_PEPPER")) {
  if (typeof challengeId !== "string" || !/^[a-f0-9]{32}$/.test(challengeId)) throw new Error("Invalid challenge ID");
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) throw new Error("OTP must contain six digits");
  return createHmac("sha256", key).update("alpinoss-phone-otp-v1:").update(challengeId).update(":").update(code).digest("hex");
}

export function verifyPhoneOtp({ challengeId, code, otpHash, expiresAt, attemptCount = 0, now = Date.now(), key = readBase64Key("ALPINOSS_OTP_PEPPER") }) {
  if (!Number.isInteger(attemptCount) || attemptCount < 0 || attemptCount >= OTP_MAX_ATTEMPTS) return false;
  const expiry = new Date(expiresAt).getTime();
  if (!Number.isFinite(expiry) || expiry <= now) return false;
  let candidate;
  try { candidate = Buffer.from(hashPhoneOtp(challengeId, code, key), "hex"); } catch { return false; }
  if (typeof otpHash !== "string" || !/^[a-f0-9]{64}$/.test(otpHash)) return false;
  return timingSafeEqual(candidate, Buffer.from(otpHash, "hex"));
}

export const PHONE_OTP_POLICY = Object.freeze({
  ttlSeconds: OTP_TTL_MS / 1000,
  maxAttempts: OTP_MAX_ATTEMPTS,
  resendCooldownSeconds: 60,
  maxSendsPerHour: 5
});
