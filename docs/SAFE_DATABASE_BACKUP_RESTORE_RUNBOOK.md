# ALPINOSS — Safe PostgreSQL Backup and Restore Runbook

**Status:** scheduled encrypted backups are running and their encrypted assets are verified after upload/read-back. A full restore of the 2 December backup passed in disposable PostgreSQL 18; the newer 4 December backup has not yet been restore-tested.  
**Production database:** Render PostgreSQL 18 instance reported as `nexora-business-db`; the backup preflight reports database name `nexora_business_db`.  
**Expiry notice:** Render emailed that the Free database would be suspended on 12 December 2026 unless upgraded. The currently connected Render workspace does not expose this legacy database, so its present plan/status must be confirmed in the correct Render workspace.  
**Safety rule:** all restore tests use a disposable PostgreSQL 18 service container on a GitHub-hosted runner. Production is never a restore target.

## 1. Safety boundaries

- Never run `pg_restore` against production `DATABASE_URL`.
- Never run destructive SQL or schema replacement against production during recovery testing.
- Never put database URLs, GitHub tokens or encryption keys in chat, logs, screenshots or committed files.
- Keep live payments and one-off checkout disabled. Backup work does not require enabling them.
- Do not upgrade, delete, suspend, or change the plan of a production resource without explicit owner approval.
- Stop on any mismatch or unexpected target; do not improvise against production.

## 2. Existing backup implementation

Inspected files in `payment-integrity-api/backup-runtime/`:
- `run.sh`: PostgreSQL custom-format dump, `pg_restore --list`, encryption, upload.
- `crypto.py`: AES-256-GCM; 16-byte random salt; 12-byte nonce; PBKDF2-HMAC-SHA256 with 600,000 iterations.
- `upload_backup.py`: uploads ciphertext and JSON manifest to private repository `bnexora7-eng/nexora-private-backups`, reads assets back and verifies SHA-256, applies 30-day retention.

The runner has a 90 MiB encrypted-artifact limit. `pg_restore --list` checks archive readability only; it is not a database restore. A successful encrypted upload and hash read-back do not prove recoverability.

### Scheduled backup trigger

The backup is triggered by the GitHub Actions workflow `.github/workflows/backup-schedule.yml` in `nexora-business` (schedule: `17 3 * * *` UTC). It:
1. checks that the trigger secret is present;
2. calls the Render read-only backup preflight;
3. asks the Render API to start the backup job;
4. polls the job until Render reports success and confirms GitHub asset read-back verification.

This is not a separate Render Cron service. The workflow triggers the backup inside the Render-hosted API.

### Latest verified backup evidence

- GitHub Actions run: [NEXORA scheduled encrypted database backup #20](https://github.com/bnexora7-eng/nexora-business/actions/runs/47266902348) — completed successfully on 4 December 2026.
- Preflight result: `preflight_passed`; database size 9,123,519 bytes (8.7 MiB); required backup configuration flags were present.
- Render accepted the backup job; the final poll reported successful upload and GitHub asset read-back verification.
- Private release: [nexora-backup-20261204T042925Z](https://github.com/bnexora7-eng/nexora-private-backups/releases/tag/nexora-backup-20261204T042925Z).
- Encrypted dump: `nexora-20261204T042925Z.dump.enc` (43,711 bytes).
- Manifest: `nexora-20261204T042925Z.manifest.json` (412 bytes).

The preflight reported GitHub Actions secret read access as `forbidden_or_rate_limited`, while the write-test endpoint was available. This did not prevent the scheduled backup from completing. Do not infer that the restore workflow can access the private release until its own download step succeeds.

## 3. Source mirror

The private source mirror is separate from the database backup:
- Latest run: [ALPINOSS private source mirror](https://github.com/bnexora7-eng/nexora-private-backups/actions/runs/47269908991) — success on 4 December 2026.
- Latest release: [alpinoss-source-20261204T045410Z](https://github.com/bnexora7-eng/nexora-private-backups/releases/tag/alpinoss-source-20261204T045410Z).
- Source bundle: 1,809,955 bytes, accompanied by a manifest.

This confirms that a private source bundle was created; it does not replace a tested database restore.

## 4. Manual PostgreSQL restore workflow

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

### Required GitHub Actions secrets

In the **nexora-business** repository, configure:
- `BACKUP_READ_TOKEN`: fine-grained token with read-only Contents access to `bnexora7-eng/nexora-private-backups`.
- `BACKUP_ENCRYPTION_KEY`: the exact existing backup encryption passphrase, at least 24 characters.

Do not create a new encryption key for restore testing; it must match the key used when the backup was encrypted. Do not paste either secret into chat.

### Restore-test status

- The 4 December main-branch run [47240381011](https://github.com/bnexora7-eng/nexora-business/actions/runs/47240381011) used the older timestamp `20261203T052351Z` and failed because that release was not found.
- Draft PR [#35](https://github.com/bnexora7-eng/nexora-business/pull/35) updates the workflow default to the existing 4 December release timestamp `20261204T042925Z`. It is not merged and no restore result has been produced from that change yet.
- A separate restore workflow in the private backup repository failed at its GitHub OIDC key-retrieval step with HTTP 403, before download, decryption or restore. Treat this as a separate authentication issue; it is not evidence that the encrypted backup itself is corrupt.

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

## 6. Production health and outstanding access

- The 4 December GitHub Pages deployment [run 47241727607](https://github.com/bnexora7-eng/nexora-business/actions/runs/47241727607) passed all checks, including public pages, privacy/account-deletion pages, Render API health/demo checks and browser checks.
- The latest ALPINOSS Server Guardian run [47309322911](https://github.com/bnexora7-eng/nexora-business/actions/runs/47309322911) passed API/PostgreSQL readiness, seven public routes, HTTPS certificate and privacy/account-deletion checks.
- Guardian no longer checks Render CPU/memory/database metrics because the GitHub Actions `RENDER_API_KEY` was rejected with HTTP 401; see [issue #31](https://github.com/bnexora7-eng/nexora-business/issues/31). This is a metrics-credential issue, not proof that the API or database is down.
- The currently connected Render workspace is `Alpinoos's workspace` and exposes no services or Postgres instances. The legacy workspace and resource IDs from Render notices return Forbidden/Not Found through this connection. The correct Render account/workspace must be connected before the 12 December database expiry notice can be resolved or its plan confirmed.

## 7. Current release gate

- Scheduled encrypted backup: **verified upload and asset read-back**.
- Private source mirror: **latest bundle created successfully**.
- Full PostgreSQL restore: **not yet tested successfully**.
- Legacy Render database plan/expiry: **not confirmed in the currently connected workspace**.
- Live payments and paid AI features: **remain disabled**.

Database recovery is not complete until a full disposable restore passes and the legacy Render database's plan/retention status is confirmed. Preserve all known-good releases.
