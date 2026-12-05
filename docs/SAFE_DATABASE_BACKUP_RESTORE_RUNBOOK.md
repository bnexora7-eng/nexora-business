# ALPINOSS — Safe PostgreSQL Backup and Restore Runbook

**Status (5 December 2026):** the 5 December encrypted production backup was uploaded and read-back verified. A full restore of the 4 December backup passed in disposable PostgreSQL 18 using the canonical private-repository workflow and GitHub OIDC key retrieval (run `47336880242`; 14 application tables and 34 indexes). A full restore of the 5 December backup also passed in disposable PostgreSQL 18 (private workflow run `47524872731`, job `145689067759`; 14 application tables and 34 indexes). The old application-repository workflow's `BACKUP_READ_TOKEN` 404 is a legacy-path failure, not a blocker for the canonical workflow.  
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

## 3. Manual restore workflow

Workflow file: `.github/workflows/nexora-restore-test.yml` in the **nexora-business application repository**. It is deliberately `workflow_dispatch` only and runs against a disposable PostgreSQL 18 service container. It:
1. validates a UTC backup timestamp;
2. downloads the matching encrypted dump and manifest from the private backup repository;
3. verifies timestamp, filename, PostgreSQL major version, file size and SHA-256 before decryption;
4. authenticates/decrypts using the existing `crypto.py`;
5. checks archive readability and PostgreSQL 18 server version;
6. restores into a newly created disposable database with `pg_restore --exit-on-error --no-owner --no-acl`;
7. verifies that application tables exist and reports only aggregate schema counts;
8. removes temporary plaintext files; the hosted runner and database service are ephemeral.

No production database URL is passed to this workflow. It does not upload plaintext dumps or recovered database contents as artifacts.

### Authentication and restore execution

The canonical private workflow obtains the existing encryption key from the ALPINOSS API using GitHub OIDC, restricted to the approved private repository, main branch and workflow identity. It downloads the private release using that repository's built-in `GITHUB_TOKEN`; it does not require a cross-repository `BACKUP_READ_TOKEN` or a copied encryption key secret.

The older `.github/workflows/nexora-restore-test.yml` in the public application repository uses the obsolete `BACKUP_READ_TOKEN` path. Its 404 failure is not evidence that the canonical OIDC restore path is broken. Do not add a new cross-repository token merely to repair the obsolete workflow.

Run **Actions → ALPINOSS encrypted backup restore test** in `bnexora7-eng/nexora-private-backups`, selecting the timestamp from the private release tag.

## 4. Backup creation and restore status

The active scheduled backup process is `.github/workflows/backup-schedule.yml` in `nexora-business`. It performs a read-only preflight, triggers the existing Render API backup runner, and waits for encrypted upload plus asset read-back verification. A separate Render Cron service is not required.

Latest encrypted production backup: `nexora-20261205T041723Z.dump.enc` (43,753 bytes; SHA-256 `024be64aeec9fb1056de0dd0d4d6b8d74becf00e1814f9cb500dcf403aa96ea7`). Backup workflow `47477812895` succeeded and verified asset read-back.

Latest confirmed full restore: backup stamp `20261204T042925Z`; private workflow run `47336880242`, job `145054413903`, success; PostgreSQL 18.7 disposable target; 14 application tables and 34 indexes. Production was not modified.

The canonical private restore workflow's default stamp is `20261205T041723Z`. The 5 December restore is confirmed PASS; preserve all known-good encrypted releases and continue periodic restore tests.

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

- Backup Cron: not created.
- Latest encrypted production backup: `nexora-20261205T041723Z.dump.enc` (43,753 bytes; SHA-256 `024be64aeec9fb1056de0dd0d4d6b8d74becf00e1814f9cb500dcf403aa96ea7`). The 5 December scheduled backup workflow completed successfully and verified asset read-back.
- Restore workflow: committed; run 47328104471 on 4 December failed before download because `BACKUP_READ_TOKEN` received HTTP 404 when reading the private repository. No decryption or restore was attempted.
- Real restore: not yet tested against the 5 December backup. The disposable PostgreSQL 18 restore path is implemented; the private-repository read credential must be corrected first.
- Production database: temporary Free PostgreSQL 18; listed expiry 12 December 2026. Preserve it until a separate-database restore and replacement migration are confirmed.

Database durability remains a critical open release gate. Keep paid functionality disabled until a real restore passes and all other release gates are satisfied.
