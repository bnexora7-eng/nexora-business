-- ALPINOSS Identity & Account Protection
-- Additive migration only. Review and apply in staging after a verified backup.
-- Phone data must be encrypted in the application before insertion.
-- phone_hmac is HMAC-SHA-256(E.164) using a dedicated server-side secret.

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS phone_e164_ciphertext BYTEA,
  ADD COLUMN IF NOT EXISTS phone_hmac CHAR(64),
  ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS phone_key_version SMALLINT;

-- A phone identity becomes unique only after successful OTP verification.
-- Pending challenges do not reserve a phone number.
CREATE UNIQUE INDEX IF NOT EXISTS app_users_verified_phone_hmac_unique_idx
  ON app_users (phone_hmac)
  WHERE phone_verified_at IS NOT NULL AND phone_hmac IS NOT NULL;

CREATE TABLE IF NOT EXISTS phone_verification_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  phone_hmac CHAR(64) NOT NULL,
  otp_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  attempt_count SMALLINT NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 6),
  send_count SMALLINT NOT NULL DEFAULT 1 CHECK (send_count BETWEEN 1 AND 5),
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS phone_verification_challenges_user_created_idx
  ON phone_verification_challenges (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS phone_verification_challenges_expiry_idx
  ON phone_verification_challenges (expires_at)
  WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS account_identity_audit (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT REFERENCES app_users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'phone_challenge_requested',
    'phone_verified',
    'phone_change_requested',
    'phone_change_completed',
    'phone_removed',
    'phone_recovery_reviewed'
  )),
  identity_hmac CHAR(64),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS account_identity_audit_user_created_idx
  ON account_identity_audit (user_id, created_at DESC);
