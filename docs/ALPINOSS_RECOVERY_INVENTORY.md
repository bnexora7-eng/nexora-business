# ALPINOSS — recovery inventory

**Snapshot date:** 2 December 2026  
**Purpose:** locate existing project work and identify which recovery points have actually been verified. This is an inventory, not a claim that every item has been restored.

## 1. Main source repository

- Repository: https://github.com/bnexora7-eng/nexora-business
- Main branch currently points to commit: `f6f93855e68e0ab2526efc0a33c700f090ac99de`
- The repository contains many historical feature, backup and recovery branches. Do not delete, squash, rebase or merge historical branches without reviewing their contents.
- GitHub branch listing at snapshot time showed the listed branches as **not protected**. Treat branch deletion or force-push as a material risk. Enable branch protection/rulesets and MFA manually in GitHub settings when available; this connector cannot configure those settings.
- Database architecture and private-assistant proposal: PR #33, draft and not merged: https://github.com/bnexora7-eng/nexora-business/pull/33

## 2. Encrypted database backup repository

- Repository: https://github.com/bnexora7-eng/nexora-private-backups
- Snapshot check found 18 published encrypted backup releases, from 15 November through 2 December 2026.
- Each listed release contains an encrypted `.dump.enc` file and a JSON manifest; assets reported uploaded by GitHub.
- Latest release: `nexora-backup-20261202T051903Z`
  - Encrypted dump: `nexora-20261202T051903Z.dump.enc` (43,623 bytes)
  - Manifest: `nexora-20261202T051903Z.manifest.json` (412 bytes)
  - Dump SHA-256: `1475275d005e45e2af49aaae19ccc00711a655f42a3c64f6ef137c0eb4090b87`
  - Manifest SHA-256: `a77c079cf97a043066a4eda521533c931598a2864aedf6753aa8539162a7ad8c`
  - Upload/read-back workflow: https://github.com/bnexora7-eng/nexora-business/actions/runs/46816179461 (completed successfully on 2 December 2026).
- The latest 2 December backup has **not yet passed the isolated PostgreSQL restore test** at the time of this inventory.

## 3. Known restore evidence

- Backup dated 1 December, `nexora-backup-20261201T051545Z`, was previously restored successfully to Neon PostgreSQL 18.
- Recorded validation: AES-256-GCM authentication/decryption, SHA-256/manifest validation, pg_restore, 14 application tables and 34 indexes passed. This is evidence for that 1 December recovery point, not proof for every later backup.
- The 2 December isolated restore-test workflow run #46925708106 is still **queued**, with no conclusion and no jobs reported at the latest check: https://github.com/bnexora7-eng/nexora-business/actions/runs/46925708106
- Do not restore over the live Neon database as a test. Use a disposable PostgreSQL instance only.

## 4. Live service health evidence

- ALPINOSS Server Guardian run #46930335419 completed successfully on 2 December 2026: https://github.com/bnexora7-eng/nexora-business/actions/runs/46930335419
- It reported the public homepage and six public routes returning HTTP 200, and the Payment Integrity API readiness check reporting database connectivity.
- This is a point-in-time health check, not a backup or restore test.

## 5. Safe recovery rules

1. Preserve all existing branches, pull requests, releases and encrypted assets. Do not delete old recovery points to save space without a verified retention plan.
2. Keep the backup encryption key separate from the backup repository and maintain an owner-controlled offline recovery copy.
3. Verify every new backup by checksum and read-back; consider it fully protected only after a successful isolated restore test.
4. Never run a restore against production without explicit owner approval and a separately verified pre-restore backup.
5. Keep an independent copy outside GitHub as well. A GitHub-only backup is not a complete 3-2-1 strategy.
6. Do not put credentials, tokens, private keys or database connection strings in this inventory or in Git.

## 6. Gaps still open

- The latest 2 December isolated restore test is queued, not passed.
- A verified owner-controlled offline copy outside GitHub has not been confirmed in this inventory.
- Branch protection/rulesets and account MFA state were not verified or changed by this audit.
- No separate assistant database exists yet; its schema remains a proposal.
- The inventory does not prove that every historical Replit, Render, Gmail, Fliki or local-device artifact has an independent copy.

**Status vocabulary:** uploaded = file is present in release storage; checksum-verified = manifest/hash matched; restore-tested = successfully restored in an isolated target. These states must not be conflated.
