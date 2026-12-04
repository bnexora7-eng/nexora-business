# ALPINOSS Identity & Account Protection

Status: cryptographic groundwork, additive database migration, and a guarded Bird SMS adapter are committed to a draft pull request; not deployed. The product decision is confirmed: every new account must verify both email and mobile phone before receiving an authenticated session.

## Objective

Reduce duplicate and abusive account creation while preserving legitimate access for people who share devices, networks, households, workplaces, or public connections.

The product rule is **one verified ALPINOSS account per verified phone identity**. A different email address must not bypass an already verified phone identity. A phone number is a uniqueness signal, not conclusive legal identity proof: numbers can be shared or recycled.

## Existing baseline (verified in repository)

- `app_users.email` is unique in PostgreSQL.
- Registration trims and lowercases email addresses before insert.
- Email verification is required before login.
- Passwords use salted scrypt; sessions and email-action tokens are stored as SHA-256 hashes.
- Authentication attempts have a PostgreSQL-backed IP rate limit.
- Currently, the application does not verify phone numbers; a different email can therefore create another account.

## Confirmed product policy

Every new account must complete both email verification and SMS one-time-password (OTP) phone verification before login/session issuance. Existing accounts must not be silently locked out by this change; they will be asked to add and verify a phone at their next eligible sign-in, with a documented recovery path.

## Security design

### Phone identity storage

- Normalize input to E.164 using a maintained phone-number parsing library; reject invalid or unsupported numbers.
- Encrypt the canonical phone number in the application before storing it. The migration provides a BYTEA ciphertext field; encryption keys remain in the deployment secret store and never in PostgreSQL or source control.
- Compute a keyed HMAC-SHA-256 of the canonical E.164 value using a separate secret. Use the HMAC for uniqueness checks; never use an unkeyed phone hash.
- Enforce uniqueness only after successful verification using a partial unique index. Pending challenges do not reserve numbers.
- Define key versioning and a tested rotation procedure before production use.

### OTP lifecycle

- Generate cryptographically random numeric codes; store only a keyed hash, never plaintext OTPs.
- OTP expires after 5 minutes, is single-use, and permits at most 6 verification attempts.
- Limit sends to 5 per rolling hour per account/phone identity, enforce a 60-second resend cooldown, and retain only the minimum challenge history needed for security.
- Return generic responses that do not disclose whether a phone number belongs to another account.
- Apply registration, challenge, resend, and verification rate limits. IP/device signals may add friction but must not be the sole basis for permanent denial.

### Account and recovery rules

- Do not automatically merge accounts or transfer payments, content, or entitlements.
- Changing a verified phone requires recent authentication, OTP verification of the new number, notification to the existing verified email, and an audit event.
- Provide a secure recovery process for lost/recycled numbers and false duplicate matches.
- Support shared devices and shared networks. No invasive browser fingerprinting, facial recognition, biometrics, or government-ID collection in this phase.

## Implemented groundwork (not wired into account routes)

- `src/phone-identity.js` provides strict E.164-format validation, keyed HMAC identity derivation, AES-256-GCM phone encryption/decryption, random six-digit OTP generation, challenge-bound HMAC OTP hashes, expiry checks, attempt-count checks, and policy constants.
- `test/phone-identity.test.js` covers canonical format validation, HMAC stability, encryption round-trip/tamper detection, and OTP expiry/attempt behavior.
- The cryptographic helpers require three independent 32-byte base64 keys: `ALPINOSS_PHONE_ENCRYPTION_KEY`, `ALPINOSS_PHONE_HMAC_KEY`, and `ALPINOSS_OTP_PEPPER`. These must be generated and stored only in the deployment secret manager. They are not configured in this repository or production.
- The helpers are not yet connected to registration, login, or database challenge persistence. No account policy has changed.
- `src/sms-provider.js` provides a Bird adapter using Bird's EU/US regional API host and built-in `bird_otp_verification` template. `ALPINOSS_SMS_MODE` defaults to `mock`; mock mode never performs network I/O. Bird mode requires an explicit `ALPINOSS_SMS_MODE=bird` and a regional `BIRD_API_KEY`.
- `test/sms-provider.test.js` tests mock isolation, E.164/code validation, the regional request shape, and provider rejection using an injected fake fetch. These tests do not send real SMS. The adapter is not imported by the server routes and is not active in production.

## Database groundwork

`payment-integrity-api/migrations/20261204_identity_phone_verification.sql` is an additive, **not automatically applied** migration. It adds encrypted phone storage, HMAC uniqueness after verification, OTP challenge state, and identity audit events. It must be reviewed and tested against a disposable PostgreSQL instance before any staging or production application.

## Remaining implementation sequence

1. Bird is the selected candidate provider for the integration; review its data-processing terms, destination-country availability, sender/template behavior, and final pricing before any live use.
2. Configure credentials only in the deployment secret manager after separate approval. Never commit credentials. Do not set `ALPINOSS_SMS_MODE=bird` until a live-send test is explicitly approved.
3. Wire the provider into OTP challenge persistence and send/verify endpoints, then implement session gating.
4. Update web and Android registration/login flows to require both verification steps.
5. Add unit, integration, concurrency, migration, privacy, rate-limit, and recovery tests.
6. Verify backup/restore and staging behavior. Production activation requires separate explicit approval.

## Acceptance criteria

- Two accounts cannot verify the same canonical phone identity concurrently.
- A phone identity is not reserved before successful OTP verification.
- OTPs are one-time, short-lived, rate-limited, and stored only as keyed hashes.
- API responses do not reveal whether an email or phone belongs to an existing account.
- A new account cannot receive a session until email and phone are verified.
- Existing users have a safe phone-enrollment and recovery path; they are not mass-deleted or automatically merged.
- Shared IPs/devices do not cause automatic permanent bans.
- All new personal data has a documented purpose, retention period, access controls, and deletion behavior.
- Migration and restore tests pass before rollout.

## Explicit non-goals

- No claim of guaranteed one-human-one-account enforcement.
- No identity matching based solely on IP address, device fingerprint, name, or inferred demographics.
- No automatic account merging, deletion, or production enforcement in this proposal.
