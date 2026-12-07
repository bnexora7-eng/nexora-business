# ALPINOSS — seven-point security review

**Review date:** 7 December 2026  
**Scope:** repository source, API authorization, account lifecycle, data handling, dependency audit evidence, backup/restore and operational monitoring.  
**Decision:** **NO-GO for public production launch.** This is a code and evidence review, not an external penetration test or legal certification.

## 1. Encrypted backups

**Evidence reviewed**
- Encrypted backup created on 6 December: `nexora-20261206T040931Z.dump.enc`, 43,794 bytes; SHA-256 `506f26373fe15723a7170946649ea16966afef8a4de15c9d7f46ac808cbdae43`.
- Private backup repository release `nexora-backup-20261206T040931Z` contains the encrypted dump and manifest.
- The previous 5 December encrypted backup is also retained and read-back verified.
- No 7 December backup release was present in the private repository release list at review time.

**Result:** 6 December encrypted backup and read-back verified; 7 December daily backup is missing. Run the existing manual backup workflow before relying on the database as fully current.

## 2. Restore test

**Evidence reviewed**
- Full restore of the 6 December backup `20261206T040931Z` passed in private workflow run `47652193286`, job `146090554836`.
- AES-256-GCM authentication/decryption, PostgreSQL 18.7 archive validation, `pg_restore --exit-on-error`, schema validation: PASS.
- Restored schema contained 14 application tables and 34 indexes; production was not modified.
- The 5 December snapshot restore also passed in run `47524872731`.

**Result:** latest available snapshot (6 December) successfully restored in an isolated PostgreSQL 18.7 instance. The missing 7 December backup remains the only freshness gap.

## 3. Monitoring

**Evidence reviewed**
- ALPINOSS server guardian workflow run `47750891289` completed successfully on 7 December.
- Guardian checks are read-only and do not restart services or mutate customer data.
- API backup runtime checks on current security branch are running separately; these are code/configuration checks, not proof that a fresh database backup ran.

**Result:** monitoring gate passed for the recorded guardian run. Continue scheduled monitoring and investigate every failed or stale signal.

## 4. Full security audit

### Controls confirmed in source
- Passwords are hashed with scrypt; session tokens are random and stored as SHA-256 hashes.
- Login, registration, password-reset and related flows use rate limits; registration IP identifiers are hashed before storage.
- Email verification, one-use action tokens, expiry checks and session revocation after password/email changes are implemented.
- Operator-only quotation endpoints and backup operations require bearer secrets with constant-time comparison.
- User project queries are scoped by authenticated user ID; cross-account project access returns 404.
- Marketplace actions distinguish buyer/seller roles; non-participant order-action attempts now return 404 rather than disclosing that an order exists.
- Account deletion now removes marketplace orders, reviews, disputes, payout requests, listings and seller profiles associated with the account before deleting the user. It also removes account-linked project quotes, milestones and billing drafts, while detaching retained settlement-ledger references. This prevents restrictive foreign keys from blocking deletion and removes the current user-linked personal-data records. Live Marketplace checkout, escrow and payouts remain disabled.
- Webhook events require a timestamped signature; duplicate provider/event IDs are rejected.
- Request bodies are capped at 64 KiB. API responses set no-store, nosniff, frame denial, restrictive CSP, referrer and permissions policies, and HSTS.
- CORS only grants the configured ALPINOSS web origin.
- Account deletion removes user-linked workspace/community/project data and sessions; legally required payment records are detached from the deleted account.

### Findings that block a clean security sign-off
1. Earlier Android validation runs on PR #56/#57 failed the mobile audit on high-severity `cross-spawn` and `tar` findings. The newer Android validation workflow on PR #60 passed (run `47776193466`), so the current candidate branch has a successful validation signal; keep the narrow Expo/Metro exceptions under review and do not weaken the audit gate.
2. Expo SDK 54's `tar@7.5.24` compatibility exception remains documented as a build-tool risk. Remove it when a compatible Expo CLI/SDK release or verified upstream fix is available.
3. No independent external penetration test, threat-model review by a second security engineer, or formal vulnerability disclosure process was evidenced.
4. Production email sender/domain verification and end-to-end account email delivery are not confirmed.
5. The current Render PostgreSQL Free instance is temporary and has an approaching expiry; durable production recovery must be arranged before that date.

**Result:** source-level review completed; security sign-off remains open until the remaining external and operational controls are resolved.

## 5. Permission tests

Existing integration coverage checks:
- unauthenticated access to operator, backup and customer quote endpoints;
- customer quote visibility scoped to the signed-in user;
- cross-account project detail, experiment and next-action requests return 404;
- project lists are isolated by user;
- password reset and email-change session revocation;
- account deletion invalidates the session and removes linked data.

This branch adds integration coverage for:
- private workspace and seller-profile isolation;
- Marketplace order visibility restricted to buyer and seller;
- only sellers may accept/fulfil orders and only buyers may confirm completion;
- non-participant order actions and reviews do not disclose order existence;
- buyer review is permitted only after completion;
- Marketplace records are removed when an account is deleted, while legally required one-time payment ledger rows are detached from the deleted user.

**Result:** PASS in the current security branch integration suite — run `47778825338`, 33 tests passed, 0 failed.

## 6. Data-protection tests

Existing integration coverage verifies:
- account deletion removes the user, sessions, action tokens, posts, listings, seller profile, marketplace orders/reviews/disputes/payout requests, workspace, project records, project quotes/milestones/billing drafts and AI usage windows;
- payment records retained for legal/accounting reasons are detached from the deleted user;
- password reset revokes active sessions;
- email changes keep the current address until destination verification and revoke active sessions after confirmation;
- webhook persistence rejects duplicates and stores normalized event fields;
- public demo events use temporary in-memory storage with TTL and bounded capacity;
- request/response size limits and non-cacheable API responses are in place.

**Limitations:** no evidence of an independent GDPR/privacy impact assessment, legal review of retention periods, or end-to-end verification of all connected third-party processors was found. These require owner/legal review and provider-side evidence.

**Result:** PASS for the tested API data lifecycle in run `47778825338` (33/33 tests). Legal/privacy compliance is not certified by automated tests.

## 7. Final production-readiness decision

**Decision: NOT APPROVED for public paid production launch.**

Reasons:
- the current candidate's Android validation passed (run `47776193466`), and the security branch API integration suite passed 33/33 (run `47778825338`);
- 7 December backup artifact is missing; the latest available 6 December snapshot was restored successfully in isolation;
- Render PostgreSQL Free expiry requires a separately approved continuity decision;
- owner-controlled sending domain and real transactional email delivery are not verified; Netlify site access is currently SSO-restricted to the team;
- Android validation APK was produced in workflow run `47776193466` (artifact `alpinoss-android-validation-apk`, APK extracted and SHA-256 verified locally); physical-device acceptance and Google Play publication remain incomplete;
- business identity, tax/VAT, provider onboarding, legal terms and payment lifecycle gates remain open;
- live payments and paid AI are correctly disabled and must stay disabled.

The security branch backup runtime checks passed in run `47778824863`; this is not a new encrypted database snapshot and does not replace the missing 7 December backup artifact.

This decision does **not** authorize a production migration, paid infrastructure change, payment activation, key rotation, deployment or PR merge. Those actions require separate owner approval.

## Required closure sequence
1. Run the existing manual backup workflow, verify encrypted upload/read-back, then restore that exact dated snapshot in disposable PostgreSQL 18.
2. Keep the Android dependency audit green; remove the documented Expo `tar` exception only after a compatible upstream fix or SDK upgrade is verified.
3. Keep API and mobile CI green, including the new permission tests.
4. Register an owner-controlled sending domain, verify it with the selected email provider, and complete real inbox tests.
5. Resolve durable database hosting before the current Free instance expires, with explicit approval of the final monthly total.
6. Install the generated Android validation APK on a physical Android device, complete acceptance checks, then complete Google Play release preparation and submission after owner approval.
7. Complete independent penetration testing and business/legal/provider gates, then re-run this checklist and issue a new release decision.
