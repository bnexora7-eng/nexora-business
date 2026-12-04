# ALPINOSS Identity & Account Protection

Status: design proposal; not deployed. This document defines a privacy-preserving account-integrity design for review before implementation.

## Objective

Reduce duplicate and abusive account creation while preserving legitimate access for people who share devices, networks, households, workplaces, or public connections.

The product rule is **one verified ALPINOSS account per person where a reliable proof is available**. A different email address alone must not automatically create a second identity, but IP address, browser fingerprint, or device signal alone must never be treated as proof that two registrations belong to the same person.

## Existing baseline (verified in repository)

- `app_users.email` is unique in PostgreSQL.
- Registration trims and lowercases email addresses before insert.
- Email verification is required before login.
- Passwords use salted scrypt; sessions and email-action tokens are stored as SHA-256 hashes.
- Authentication attempts have a PostgreSQL-backed IP rate limit.
- There is currently no verified phone identity, person-level identifier, device registry, or duplicate-person detection. Therefore, a user can currently register another account with a different email address.

## Proposed controls

### 1. Keep email uniqueness and verification

- Preserve the database unique constraint on normalized email.
- Normalize whitespace and case consistently at every registration, login, and email-change path.
- Do not silently merge accounts based on similar email addresses or provider-specific aliases.
- Email changes require recent re-authentication and verification of the new address. Keep an auditable, time-limited change record.

### 2. Add verified phone as a person-level uniqueness signal (decision required)

For stronger one-person/one-account enforcement, offer phone verification using an OTP provider.

- Store the phone number encrypted for account recovery and a keyed HMAC of its canonical E.164 form for uniqueness checks; never store OTP values.
- Enforce a unique database constraint on the HMAC identity after successful verification.
- Do not expose whether a phone number is already registered; use a generic response.
- Provide number-change, lost-number, accessibility, and human-review recovery paths.
- Decide whether phone verification is mandatory for all accounts or required only for higher-risk actions. Mandatory verification increases assurance but also creates privacy, accessibility, cost, and exclusion trade-offs.
- Keep the HMAC key in the deployment secret store, separate from the database. Define a controlled key-rotation/migration procedure before launch.

A verified phone number is a useful uniqueness signal, not conclusive legal identity proof. People may share or recycle numbers, and determined actors can obtain additional numbers.

### 3. Add proportionate abuse-risk signals

- Apply rate limits to registration, verification, login, resend, and recovery.
- Optionally use a first-party random device credential stored with user consent and a short, documented retention period.
- Use IP/device signals only to increase friction (for example, CAPTCHA or step-up verification), never as the sole reason for permanent account denial.
- Avoid invasive browser fingerprinting and avoid collecting precise location for account matching.
- Support shared devices and shared networks.

### 4. Account integrity and recovery

- Add a security page showing verified email/phone and active sessions.
- Notify the existing verified address about sensitive identity changes.
- Require recent authentication for changing email/phone, revoking all sessions, and account recovery.
- Provide an appeal path for false-positive duplicate detection.
- Never automatically merge two accounts or transfer payments, content, or entitlements based only on risk scores.

## Suggested implementation sequence

1. Confirm product policy: phone verification mandatory at registration, or step-up only for higher-risk actions.
2. Select a transactional SMS provider and assess data-processing terms, regional availability, pricing, and delivery reliability.
3. Design additive PostgreSQL migrations with encrypted phone storage, HMAC uniqueness, verification timestamps, and audit events.
4. Implement OTP issue/verify endpoints with expiry, attempt limits, resend cooldowns, generic responses, and abuse controls.
5. Add verified phone change/recovery flows and account security notifications.
6. Add non-blocking risk scoring and optional CAPTCHA/step-up challenges.
7. Add unit, integration, concurrency, migration, privacy, and recovery tests.
8. Deploy to staging, verify backup/restore, then obtain explicit release approval before production rollout.

## Acceptance criteria

- Two accounts cannot verify the same canonical phone identity concurrently.
- Email uniqueness remains enforced under concurrent registration.
- Unverified phone numbers never reserve an identity.
- OTPs are one-time, short-lived, rate-limited, and stored only as hashes.
- API responses do not reveal whether an email or phone belongs to an existing account.
- Shared IPs/devices do not cause automatic permanent bans.
- Users can recover access after changing or losing a phone number through a documented secure process.
- All new personal data has a documented purpose, retention period, access controls, and deletion behavior.
- Existing accounts and their data remain unchanged by the migration.

## Explicit non-goals

- No claim of guaranteed one-human-one-account enforcement.
- No identity matching based solely on IP address, device fingerprint, name, or inferred demographics.
- No facial recognition, biometric identification, or government-ID collection in this phase.
- No automatic account merging, deletion, or production enforcement in this proposal.
