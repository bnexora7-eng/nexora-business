# ALPINOSS — seven-point security review

**Review date:** 7 December 2026  
**Scope:** repository source, API authorization, account lifecycle, data handling, dependency audit evidence, backup/restore and operational monitoring.  
**Decision:** **NO-GO for public production launch.** This is a code and evidence review, not an external penetration test or legal certification.

## 1. Encrypted backups

**Evidence reviewed**
- Encrypted backup created on 7 December: `nexora-20261207T083911Z.dump.enc`, 43,839 bytes; SHA-256 `1fdb8e52bde62910190ec12812ff2ffc20ebdd72d50f7412dbd8068aa516decb`.
- Private backup repository release `nexora-backup-20261207T083911Z` contains the encrypted dump and manifest; upload/read-back verification passed in workflow run `47782293384`.
- The 7 December snapshot was then decrypted and restored into a disposable PostgreSQL 18.7 instance in private workflow run `47782788623`; schema validation passed with 14 application tables and 34 indexes.
- The 6 December and earlier snapshots remain retained.

**Result:** 7 December encrypted backup, manifest/hash verification, upload/read-back and isolated restore all PASS. The daily backup freshness gap is closed; production was not modified.

## 2. Restore test

**Evidence reviewed**
- Full restore of the 7 December backup `20261207T083911Z` passed in private workflow run `47782788623`, job `146505667716`.
- AES-256-GCM authentication/decryption, encrypted SHA-256 and manifest checks, PostgreSQL 18.7 archive validation, `pg_restore --exit-on-error`, schema validation: PASS.
- Restored schema contained 14 application tables and 34 indexes; production was not modified.
- The 6 December and 5 December snapshot restores had also passed in earlier runs.

**Result:** latest 7 December snapshot successfully restored in an isolated PostgreSQL 18.7 instance. Backup freshness and restore evidence are current.

## 3. Monitoring

**Evidence reviewed**
- ALPINOSS server guardian workflow run `47750891289` completed successfully on 7 December.
- Guardian checks are read-only and do not restart services or mutate customer data.
- API backup runtime checks on the current security branch completed successfully in workflow run `47778824863`; these are code/configuration checks, not proof that a fresh database backup ran.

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
4. Render logs show the actual production email failure: Brevo rejected the configured API key with `401 Key not found` on 30 November 2026; verification-email attempts consequently failed. Current Render environment variable names include `BREVO_API_KEY`, `BREVO_FROM`, `SMTP_USER` and `SMTP_APP_PASSWORD` (values were not read). This security branch adds authenticated SMTP fallback for provider HTTP errors and network failures, strictly validates SMTP host/port/TLS configuration, and now requires encrypted SMTP transport (STARTTLS or implicit TLS) with a minimum TLS 1.2 version. Regression tests cover Brevo 401 fallback, network-failure fallback and malformed SMTP settings. The earlier baseline CI run passed 35/35 (run `47783715460`). The latest candidate commit `b21640d0c9163f5b0ade870abb8211c0ae314138` then passed GitHub Actions Payment Integrity API tests (run `47786745081`) and API backup runtime checks (run `47786745023`). The fix is not deployed. A controlled inbox delivery test is still required after deployment; SMTP credentials may also need owner-side validation. The Brevo account welcome email recommends authenticating a sending domain, but no successful domain-authentication confirmation was found in the reviewed Gmail messages.
5. The current Render PostgreSQL Free instance is temporary and has an approaching expiry; durable production recovery must be arranged before that date.

**Result:** source-level review completed; security sign-off remains open until the remaining external and operational controls are resolved.

## 4A. Domain and authoritative DNS readiness

**Evidence reviewed**
- Hostry support ticket 28674 states that its FreeDNS service does not support domains with more than two dots. It cannot host the planned `nexora.net.eu.org` zone.
- Gmail correspondence shows that the EU.org contact activation link for the attempted contact record redirected to a password-reset flow. No successful activation or domain-registration request is evidenced; the user explicitly stated that no domain request had yet been submitted.
- EU.org's registration instructions require a working nameserver setup before submitting a domain request and note that validation is performed manually. Its general policy accepts small commercial sites but strongly asks them to use EU.org only as a last resort.
- deSEC explicitly requires a complete DNSSEC chain for every hosted domain and for separately hosted subdomains. It is therefore unsuitable unless the `net.eu.org` parent can publish a matching DS record and the chain validates. Do not treat absence of a DNSSEC lookup result as proof that the parent is unsigned; verify authoritative DS/DNSKEY state before deciding.
- ClouDNS is the strongest free candidate identified so far. Its free plan includes one zone, 50 records and 500,000 queries/month, with MX/TXT/NS record support; DNSSEC is listed only for paid plans. Public DNS observations show an existing `rr.net.eu.org` delegation using ClouDNS nameservers (`ns41–ns44.cloudns.net`), demonstrating that a child under the same `net.eu.org` branch has been hosted there. This is evidence of a working precedent, not a guarantee of acceptance for our request. ClouDNS terms warn that inactive free zones may be deleted after more than 30 days without queries.
- Hurricane Electric Free DNS remains a secondary candidate: it supports MX/TXT/NS, but its public page says DNSSEC is still being explored and does not confirm acceptance of this exact nested EU.org name.
- Hetzner DNS is another possible unsigned-zone host; public comparisons list free zones but no DNSSEC. It has no same-branch precedent identified in this review.
- No account was created, no zone was added, and no nameserver changes were made.

**Result:** domain registration and authoritative DNS remain blocked. Do not submit nameserver changes or claim ownership until EU.org contact activation is fixed and a DNS provider confirms it can host the exact child zone.

**External references:** EU.org registration procedure (`https://nic.eu.org/register.html`); EU.org general policy (`https://nic.eu.org/policy.html`); deSEC DNSSEC and subdomain requirements (`https://desec.io/faq/`, `https://desec.io/terms`); ClouDNS free plan/features (`https://www.cloudns.net/landing/page/free-dns`, `https://www.cloudns.net/features/`) and terms (`https://www.cloudns.net/tos/`); existing `rr.net.eu.org` ClouDNS delegation observation (`https://robtex.com/en/dns-lookup/org/eu/net/rr`); Hurricane Electric DNS features (`https://dns.he.net/`).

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
- 7 December backup and isolated restore are now verified (workflow runs `47782293384` and `47782788623`);
- Render PostgreSQL Free expiry requires a separately approved continuity decision;
- transactional email is currently failing in production: Render logs show Brevo `401 Key not found` on 30 November 2026. SMTP fallback is implemented but the latest regression tests for network failures and strict configuration validation have passed in the Payment Integrity API workflow (`47786745081`); no deployment has occurred. SMTP env variable names exist, but actual credential validity and controlled inbox delivery remain unverified. Brevo sender-domain authentication also remains unconfirmed. Netlify site access is currently SSO-restricted to the team;
- Android validation APK was produced in workflow run `47776193466` (artifact `alpinoss-android-validation-apk`, APK extracted and SHA-256 verified locally); physical-device acceptance and Google Play publication remain incomplete;
- business identity, tax/VAT, provider onboarding, legal terms and payment lifecycle gates remain open;
- live payments and paid AI are correctly disabled and must stay disabled.

The 7 December encrypted backup and isolated restore are confirmed by runs `47782293384` and `47782788623`; both are distinct from source-level backup runtime checks.

This decision does **not** authorize a production migration, paid infrastructure change, payment activation, key rotation, deployment or PR merge. Those actions require separate owner approval.

## Required closure sequence
1. Completed 7 December encrypted backup, upload/read-back verification and isolated PostgreSQL 18 restore.
2. Keep the Android dependency audit green; remove the documented Expo `tar` exception only after a compatible upstream fix or SDK upgrade is verified.
3. Keep API and mobile CI green, including the new permission tests.
4. Register an owner-controlled sending domain, verify it with the selected email provider, and complete real inbox tests.
5. Resolve durable database hosting before the current Free instance expires, with explicit approval of the final monthly total.
6. Install the generated Android validation APK on a physical Android device, complete acceptance checks, then complete Google Play release preparation and submission after owner approval.
7. Complete independent penetration testing and business/legal/provider gates, then re-run this checklist and issue a new release decision.
