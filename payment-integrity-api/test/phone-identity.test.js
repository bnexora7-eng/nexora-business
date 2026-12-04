import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  createPhoneOtp,
  decryptPhone,
  encryptPhone,
  hashPhoneOtp,
  normalizePhoneE164,
  phoneIdentityHmac,
  verifyPhoneOtp,
  PHONE_OTP_POLICY
} from "../src/phone-identity.js";

const encryptionKey = randomBytes(32);
const hmacKey = randomBytes(32);
const otpPepper = randomBytes(32);

test("E.164 normalization accepts canonical international numbers only", () => {
  assert.equal(normalizePhoneE164("+31612345678"), "+31612345678");
  assert.throws(() => normalizePhoneE164("0612345678"));
  assert.throws(() => normalizePhoneE164("+0123456789"));
  assert.throws(() => normalizePhoneE164("+316 1234 5678"));
});

test("phone identity uses keyed HMAC and is stable for canonical input", () => {
  const first = phoneIdentityHmac("+31612345678", hmacKey);
  assert.equal(first, phoneIdentityHmac(" +31612345678 ", hmacKey));
  assert.notEqual(first, phoneIdentityHmac("+31612345679", hmacKey));
  assert.match(first, /^[a-f0-9]{64}$/);
});

test("phone encryption uses authenticated AES-256-GCM and round-trips", () => {
  const first = encryptPhone("+31612345678", encryptionKey);
  const second = encryptPhone("+31612345678", encryptionKey);
  assert.notDeepEqual(first.ciphertext, second.ciphertext, "fresh nonce per encryption");
  assert.equal(decryptPhone(first.ciphertext, encryptionKey), "+31612345678");
  const tampered = Buffer.from(first.ciphertext);
  tampered[tampered.length - 1] ^= 1;
  assert.throws(() => decryptPhone(tampered, encryptionKey));
});

test("OTP is six digits, challenge-bound, expires, and is one-time-policy compatible", () => {
  const now = 1_800_000_000_000;
  const challenge = createPhoneOtp(now, otpPepper);
  assert.match(challenge.code, /^\d{6}$/);
  assert.equal(challenge.expiresAt.getTime(), now + 300_000);
  assert.equal(verifyPhoneOtp({ ...challenge, now, key: otpPepper }), true);
  assert.equal(verifyPhoneOtp({ ...challenge, code: "000000", now, key: otpPepper }), challenge.code === "000000");
  assert.equal(verifyPhoneOtp({ ...challenge, now: challenge.expiresAt.getTime(), key: otpPepper }), false);
  assert.equal(verifyPhoneOtp({ ...challenge, attemptCount: 6, now, key: otpPepper }), false);
  assert.notEqual(hashPhoneOtp(challenge.challengeId, challenge.code, otpPepper), challenge.otpHash);
  assert.deepEqual(PHONE_OTP_POLICY, {
    ttlSeconds: 300, maxAttempts: 6, resendCooldownSeconds: 60, maxSendsPerHour: 5
  });
});
