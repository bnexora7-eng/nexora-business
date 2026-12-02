# ALPINOSS — two independent PostgreSQL databases

Status: design and schema proposal. No live database has been created, altered, or migrated by this change.

## 1. Platform database

Purpose: the Alpinoss product itself — accounts, sessions, email actions, Community, Marketplace, business workspaces, project quotes, payment records, Payment Integrity audit, usage limits and backup-job state.

Current implementation source of truth:
- `payment-integrity-api/src/schema.sql`
- Existing restored Neon PostgreSQL 18 instance currently contains 14 application tables and 34 indexes (verified in the recovery checks recorded on 2 December 2026).

The existing Neon database is the platform database candidate. Do not recreate it or apply destructive migrations. Before any schema change, take a fresh encrypted backup and test restoration to a separate temporary database.

## 2. Private AI assistant database

Purpose: the separately operated Alpinoss assistant — project memory, conversations, encrypted messages, tasks, artifact metadata, audit history and backup verification ledger.

Proposed schema:
- `assistant-database/schema.sql`

This database must be a separate PostgreSQL database/instance, with a separate database owner, credentials, backup encryption key and restore procedure. It must not reuse the platform database credentials.

## 3. Privacy and encryption requirements

- Encrypt message bodies, memory values and sensitive task details in the application before writing them to PostgreSQL.
- Keep encryption keys outside both databases and outside Git; use a managed secret store plus an offline recovery copy controlled by the owner.
- Store only ciphertext, nonce and key-version metadata for protected content.
- Never store passwords, API tokens, provider secrets, database URLs or raw authentication tokens in conversation records or audit metadata.
- Restrict access to the owner identity. Do not add staff, shared accounts or third-party access by default.
- Use TLS for all database connections and least-privilege database roles.
- Keep operational audit metadata minimal; do not log message contents.

Application-level encryption does not conceal query metadata, timestamps, sizes or access patterns from the database provider. A self-hosted deployment would still require host, network and backup security.

## 4. Backup and recovery policy

For each database independently:
1. Encrypted daily logical backup to private storage outside the database provider.
2. Second encrypted copy on owner-controlled offline storage.
3. Retain multiple dated generations; never delete the last known-good backup as part of rotation.
4. Verify SHA-256 and manifest after upload/read-back.
5. Periodically restore into a disposable PostgreSQL 18 instance and run schema, index and application smoke checks.
6. Keep recovery keys separately from backup files.
7. Record backup and restore-test results in the corresponding backup ledger.

Target is a 3-2-1 strategy. No backup is considered verified until a restore test passes.

## 5. Safe implementation order

1. Preserve and verify the current Neon platform database.
2. Resolve and verify the latest pending GitHub backup restore test.
3. Provision a separate assistant PostgreSQL 18 instance only after provider, region, plan and cost are approved.
4. Apply the assistant schema to that new empty instance only.
5. Configure separate credentials and encryption keys.
6. Test assistant backup and restore before importing any personal conversation history.
7. Migrate Render platform database before the documented Free-instance expiry, only after the replacement restore and staging tests pass.

## 6. Explicit non-actions

This proposal does not:
- modify the existing Neon or Render databases;
- create a paid service or incur charges;
- change production `DATABASE_URL` values;
- import ChatGPT history or personal data;
- enable live payments or external AI providers;
- grant third parties access;
- delete or overwrite any backup.

All production changes require a separate explicit approval after the exact target and cost are known.
