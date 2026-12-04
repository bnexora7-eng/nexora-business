# ALPINOSS — Safe PostgreSQL Backup and Restore Runbook

**Status:** restore validation PASS for the 4 December 2026 encrypted backup.  
**Production database:** Render PostgreSQL 18, `nexora-business-db`, Frankfurt.  
**Listed Free-plan expiry:** 12 December 2026.  
**Safety rule:** all restore tests use a disposable PostgreSQL 18 service container on a GitHub-hosted runner. Production is never a restore target.

## 1. Safety boundaries

- Never run `pg_restore` against production `DATABASE_URL`.
- Never run destructive SQL or schema replacement against production during recovery testing.
- Never put database URLs, GitHub tokens or encryption keys in chat, logs, screenshots or committed files.
- Keep live payments and one-off checkout disabled. Backup work does not require enabling them.
- Only the previously approved backup Cron cost (approximately US$1/month) is in scope. Any other paid resource requires separate approval.
- Stop on any mismatch or unexpected target; do not improvise against production.

## 2. Existing backup implementation

Inspected files in `payment-integrity-api/backup-runtime/`:
- `run.sh`: PostgreSQL custom-format dump, `pg_restore --list`, encryption, upload.
- `crypto.py`: AES-256-GCM; 16-byte random salt; 12-byte nonce; PBKDF2-HMAC-SHA256 with 600,000 iterations.
- `upload_backup.py`: uploads ciphertext and JSON manifest to private repository `bnexora7-eng/nexora-private-backups`, reads assets back and verifies SHA-256, applies 30-day retention.

The runner has a 90 MiB encrypted-artifact limit. `pg_restore --list` checks archive readability only; it is not a database restore. CI crypto tests and successful upload/hash checks do not prove recoverability.

## 3. Manual restore workflow

Canonical workflow: `.github/workflows/restore-test.yml` in the **bnexora7-eng/nexora-private-backups** repository. It runs manually or when its workflow file changes, and restores only into a disposable PostgreSQL 18 service container. It uses GitHub OIDC to obtain the existing encryption key from the ALPINOSS API and the repository's built-in `GITHUB_TOKEN` to download its own private release. It does not require `BACKUP_READ_TOKEN`. It:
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

- The private backup repository workflow obtains the existing encryption key through the ALPINOSS API's GitHub OIDC endpoint. The API validates the exact repository, branch, event and workflow identity before returning the key.
- The private workflow uses its built-in `GITHUB_TOKEN` with read access to its own release assets. No cross-repository `BACKUP_READ_TOKEN` is required.
- The production encryption key remains stored only in the Render service environment. Never create a replacement key for an existing backup.
- The old `.github/workflows/nexora-restore-test.yml` in the application repository uses the legacy `BACKUP_READ_TOKEN` path and is not the canonical restore workflow. Do not use it for new restore tests.

Run **Actions → ALPINOSS encrypted backup restore test** in `bnexora7-eng/nexora-private-backups`, selecting the timestamp from the release tag. The current workflow default is `20261204T042925Z`; after a newer backup is verified, provide its stamp explicitly or update the workflow default.

## 4. Backup creation gate

The active backup process is GitHub Actions `.github/workflows/backup-schedule.yml` (daily at 03:17 UTC). It performs a read-only preflight, triggers the existing Render API's authenticated `/internal/backup` endpoint, and waits for the Render backup job to report success after encrypted release assets are read back and SHA-256 verified. The actual `pg_dump` runs inside the existing Frankfurt API service. A separate Render Cron resource is not used and must not be created for this process.

A verified backup and successful restore now exist for 4 December 2026. Continue the daily schedule and repeat restore tests periodically. Preserve prior known-good releases.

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

- Latest verified encrypted backup: `nexora-20261204T042925Z.dump.enc`, 43,711 bytes.
- Encrypted SHA-256: `9ddf14d96e4291c974a011c0782b595cac155adf4ce134e940b9f09655e33312`.
- Restore workflow run: `47336880242`, job `145054413903`, completed successfully on 4 December 2026.
- Restore evidence: OIDC authentication, private release download, manifest and SHA-256 verification, AES-256-GCM decryption, PostgreSQL 18 archive validation, `pg_restore --exit-on-error`, 14 application tables and 34 indexes. No application row contents were queried or printed.
- Temporary plaintext dump was removed; the disposable GitHub runner and PostgreSQL service were stopped.
- Active backup automation: daily GitHub Actions schedule at 03:17 UTC through the existing Render API. No separate paid Render Cron is required.
- Production database: temporary Free PostgreSQL 18 in Frankfurt; listed expiry 12 December 2026 at 14:31:31 UTC.

The 4 December backup is verified and restorable. The remaining critical gate is to secure a durable replacement or approved database plan before the Free database expires. Do not perform a production migration until the replacement target, current backup and restore plan have been reviewed.
