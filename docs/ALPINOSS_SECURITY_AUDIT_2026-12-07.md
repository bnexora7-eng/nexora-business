# ALPINOSS — seven-point security review

**Review date:** 7 December 2026  
**Scope:** repository source, API authorization, account lifecycle, data handling, dependency audit evidence, backup/restore and operational monitoring.  
**Decision:** **NO-GO for public production launch.** This is a code and evidence review, not an external penetration test or legal certification.

## 1. Encrypted backups

**Evidence reviewed**
- Encrypted backup created on 5 December: `nexora-20261205T041723Z.dump.enc`; SHA-256 recorded in the backup runbook.
- Backup workflow run `47477812895` completed successfully, including encrypted upload and read-back verification.
- Backup on 6 December completed successfully in workflow run `47606779279`; the run confirms encrypted upload and read-back verification.
- A 7 December backup artifact was not independently identified in the available workflow history at review time.

**Result:** prior encrypted backups verified; daily continuity for 7 December is not yet evidenced. Keep the backup schedule enabled and verify the next dated artifact.

## 2. Restore test

**Evidence reviewed**
- Full restore of the 5 December encrypted backup into a disposable PostgreSQL 18 instance passed in private workflow run `47524872731`.
- Earlier isolated restore validation passed in run `47524872731`; production data was not overwritten.
- The 6 December backup was read-back verified, but a separate restore of that exact snapshot was not identified.

**Result:** restore procedure proven on an isolated copy; repeat restore validation against the newest daily backup. Never restore into production as part of routine tests.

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
- Marketplace actions distinguish buyer/seller roles; an additional hardening change now makes non-participant order-action attempts return 404 rather than disclosing that an order exists.
- Webhook events require a timestamped signature; duplicate provider/event IDs are rejected.
- Request bodies are capped at 64 KiB. API responses set no-store, nosniff, frame denial, restrictive CSP, referrer and permissions policies, and HSTS.
- CORS only grants the configured ALPINOSS web origin.
- Account deletion removes user-linked workspace/community/project data and sessions; legally required payment records are detached from the deleted account.

### Findings that block a clean security sign-off
1. The current Android dependency audit is failing on high-severity `cross-spawn` and `tar` findings. The current narrow Expo/Metro exceptions do not cover the findings reported by the latest CI run. Do not weaken the audit gate or expand exceptions just to obtain a green build.
2. Expo SDK 54's `tar@7.5.24` compatibility exception remains a known high-severity build-tool risk. Resolve it through a compatible Expo CLI/SDK upgrade or a verified upstream fix, then remove the exception.
3. No independent external penetration test, threat-model review by a second security engineer, or formal vulnerability disclosure process was evidenced.
4. Production email sender/domain verification and end-to-end account email delivery are not confirmed.
5. The current Render PostgreSQL Free instance is temporary and has an approaching expiry; durable production recovery must be arranged before that date.

**Result:** source-level review completed; security sign-off remains open until the blocking items are resolved.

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
- buyer review is permitted only after completion.

**Result:** implementation and tests added; CI result must be green before this point can be marked passed.

## 6. Data-protection tests

Existing integration coverage verifies:
- account deletion removes the user, sessions, action tokens, posts, listings, workspace, project records and AI usage windows;
- payment records retained for legal/accounting reasons are detached from the deleted user;
- password reset revokes active sessions;
- email changes keep the current address until destination verification and revoke active sessions after confirmation;
- webhook persistence rejects duplicates and stores normalized event fields;
- public demo events use temporary in-memory storage with TTL and bounded capacity;
- request/response size limits and non-cacheable API responses are in place.

**Limitations:** no evidence of an independent GDPR/privacy impact assessment, legal review of retention periods, or end-to-end verification of all connected third-party processors was found. These require owner/legal review and provider-side evidence.

**Result:** automated data-lifecycle tests exist; legal/privacy compliance is not certified by these tests.

## 7. Final production-readiness decision

**Decision: NOT APPROVED for public paid production launch.**

Reasons:
- high-severity Android dependency findings currently fail CI;
- the security permission tests added in this branch still require successful CI execution;
- 7 December backup artifact and restore of the newest snapshot are not yet evidenced;
- Render PostgreSQL Free expiry requires a separately approved continuity decision;
- owner-controlled sending domain and real transactional email delivery are not verified;
- physical-device acceptance and Google Play publication remain incomplete;
- business identity, tax/VAT, provider onboarding, legal terms and payment lifecycle gates remain open;
- live payments and paid AI are correctly disabled and must stay disabled.

This decision does **not** authorize a production migration, paid infrastructure change, payment activation, key rotation, deployment or PR merge. Those actions require separate owner approval.

## Required closure sequence
1. Produce and read-back verify the next dated encrypted backup; run an isolated restore against that exact snapshot.
2. Resolve high-severity mobile dependency findings without bypassing the audit.
3. Obtain green API and mobile CI, including the new permission tests.
4. Verify the email sender/domain and complete real inbox tests.
5. Resolve durable database hosting before the current Free instance expires, with explicit cost approval.
6. Complete physical-device acceptance and all business/legal/provider gates.
7. Re-run this checklist and issue a new release decision based on current evidence.
