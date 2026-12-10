# ALPINOSS — Safe PostgreSQL Backup and Restore Runbook

**Status (7 December 2026):** the 5 December encrypted production backup was uploaded and read-back verified. The scheduled backup workflow also completed successfully on 6 December and Render confirmed that the backup job succeeded after encrypted upload and asset read-back verification. A full restore of the 4 December backup passed in disposable PostgreSQL 18 using the canonical private-repository workflow and GitHub OIDC key retrieval (run `47336880242`; 14 application tables and 34 indexes). A full restore of the 5 December backup also passed in disposable PostgreSQL 18 (private workflow run `47524872731`, job `145689067759`; 14 application tables and 34 indexes). The old application-repository workflow's `BACKUP_READ_TOKEN` 404 is a legacy-path failure, not a blocker for the canonical workflow.  
**Production database:** Render PostgreSQL 18, `nexora-business-db`, Frankfurt.  
**Listed Free-plan expiry:** 12 December 2026.  
**Safety rule:** all restore tests use a disposable PostgreSQL 18 service container on a GitHub-hosted runner. Production is never a restore target.

## 1. Safety boundaries

- Never run `pg_restore` against production `DATABASE_URL`.
- Never run destructive SQL or schema replacement against production during recovery testing.
- Never put database URLs, GitHub tokens or encryption keys in chat, logs, screenshots or committed files.
- Keep live payments and one-off checkout disabled. Backup work does not require enabling them.
- Do not upgrade, delete, suspend, or change the plan of a production resource without explicit owner approval. The existing backup scheduler runs through the Render API and does not require a separate Cron resource.
- Stop on any mismatch or unexpected target; do not improvise against production.

## 2. Existing backup implementation

Inspected files in `payment-integrity-api/backup-runtime/`:
- `run.sh`: PostgreSQL custom-format dump, `pg_restore --list`, encryption, upload.
- `crypto.py`: AES-256-GCM; 16-byte random salt; 12-byte nonce; PBKDF2-HMAC-SHA256 with 600,000 iterations.
- `upload_backup.py`: uploads ciphertext and JSON manifest to private repository `bnexora7-eng/nexora-private-backups`, reads assets back and verifies SHA-256, applies 30-day retention.

The runner has a 90 MiB encrypted-artifact limit. `pg_restore --list` checks archive readability only; it is not a database restore. CI crypto tests and successful upload/hash checks do not prove recoverability.

## 3. Canonical isolated restore workflow

Canonical workflow: `.github/workflows/restore-test.yml` in the private repository `bnexora7-eng/nexora-private-backups`. It restores only into a disposable PostgreSQL 18 service container. It obtains the existing encryption key from the ALPINOSS API using GitHub OIDC, downloads the encrypted release using the private repository's built-in `GITHUB_TOKEN`, verifies the manifest and SHA-256, decrypts with AES-256-GCM, validates the PostgreSQL 18 archive, restores with `pg_restore --exit-on-error`, checks schema counts, and removes temporary plaintext files.

Latest verified restore:
- Backup stamp: `20261205T041723Z`
- Workflow run: `47524872731`
- Job: `145689067759` — success
- Encrypted dump: 43,753 bytes; SHA-256 `024be64aeec9fb1056de0dd0d4d6b8d74becf00e1814f9cb500dcf403aa96ea7`
- AES-256-GCM authentication/decryption: PASS
- PostgreSQL 18.7 archive validation and `pg_restore --exit-on-error`: PASS
- Restored schema: 14 application tables and 34 indexes
- Production database was not modified.

The older `.github/workflows/nexora-restore-test.yml` in the public application repository uses the obsolete `BACKUP_READ_TOKEN` cross-repository path. Its 404 failure is not evidence that the canonical OIDC restore path is broken. Do not add a new cross-repository token to repair the obsolete workflow.

## 4. Backup creation and migration status

The active scheduled backup process is `.github/workflows/backup-schedule.yml` in `nexora-business`. It performs a read-only preflight, triggers the existing Render API backup runner, and waits for encrypted upload plus asset read-back verification. A separate Render Cron service is not required.

Known backup with fully recorded artifact metadata: `nexora-20261205T041723Z.dump.enc` (43,753 bytes; SHA-256 `024be64aeec9fb1056de0dd0d4d6b8d74becf00e1814f9cb500dcf403aa96ea7`). Backup workflow `47477812895` succeeded and verified asset read-back.\n\nLatest confirmed scheduled backup execution: 6 December 2026, workflow run `47606779279` (run 22), job `145947078390` — success. The Render API reported backup job `b6f1197f-f514-43fc-a6ff-430b2d074345` as succeeded at `2026-12-06T04:09:39Z`; the workflow's final step explicitly confirms encrypted upload and GitHub asset read-back verification. The Actions run does not expose the private release's filename, size or SHA-256, so those values are intentionally not inferred here. No 7 December backup success has been confirmed in this audit.

Database migration remains open: the Render PostgreSQL 18 Free instance is listed to expire on 12 December 2026 at 14:31:31 UTC. The correct Render workspace currently returns no service/database resources through the connector. Do not change or delete the production database. Provision a replacement only after its owner-controlled account is connected and the destination plan and cost are confirmed.
## 5. Restore acceptance criteria

Do not mark database recovery PASS until one real backup has:
- matching manifest timestamp, filename, size and SHA-256;
- successful AES-GCM authentication/decryption;
- successful archive listing;
- PostgreSQL major version 18 confirmed;
- `pg_restore --exit-on-error` exit code 0;
- application tables and indexes present after restore;
- no unexpected restore errors;
- verified disposable target, not production.

Record only non-sensitive evidence: backup timestamp, release tag, encrypted file size/hash, workflow run URL, PostgreSQL version, pass/fail results and UTC completion time. Do not query or print personal row data.

## 6. Current release status

- Scheduled encrypted backup: PASS — 5 December artifact metadata recorded; 6 December scheduled run also completed successfully with encrypted upload and read-back verification.
- Full restore of the 5 December backup: PASS — private workflow run `47524872731`, job `145689067759`, PostgreSQL 18.7, 14 application tables and 34 indexes.
- Production database: temporary Render Free PostgreSQL 18; listed expiry 12 December 2026 at 14:31:31 UTC.
- Replacement database: NOT YET PROVISIONED. No paid upgrade or migration has been performed.
- Email delivery: NOT CLEARED. Resend API key exists, but no verified sender is configured.
- Live payments: DISABLED pending legal/operator verification and payment-provider onboarding.
- Android: APK and signed AAB build/signature checks PASS; physical-device acceptance and Google Play submission remain open.

Database recovery is now proven for the latest backup. The remaining database gate is migration to a durable replacement before the Render Free expiry. Keep live payments disabled and preserve the encrypted backup releases.
