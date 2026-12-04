# ALPINOSS — Continuity, Project Memory and Recovery

Last updated: 2026-12-04

## Non-negotiable continuity rule

ALPINOSS work must not depend on one ChatGPT account, one chat thread, or conversational memory. Every material decision, implementation milestone, architecture change, operational risk, and recovery procedure must be recorded in version-controlled project documentation and backed up independently.

A future assistant or developer must be able to resume from this repository without asking the owner to reconstruct prior conversations.

## Source of truth

1. GitHub repository `bnexora7-eng/nexora-business`: canonical source code, API contracts, migrations, tests, architecture and operational runbooks.
2. Private repository `bnexora7-eng/nexora-private-backups`: encrypted database backup artifacts and backup manifests. Keep it private.
3. Render: deployed runtime and PostgreSQL infrastructure. Never infer that resources are deleted merely because an integration cannot list them.
4. ChatGPT conversations: working interface only; not the canonical project archive.

Do not store passwords, API tokens, encryption keys, private keys, OTP secrets, raw personal data, or database connection strings in Git, issues, documentation, or chat summaries.

## Project identity and mission

The product name is **ALPINOSS**. Historical names Nexora and Lektor refer to the same project and may remain in legacy technical paths until a controlled migration.

ALPINOSS helps people move from an idea to practical execution:
**Idea → Understand → Validate → Plan → Create → Act → Learn.**

The long-term product vision includes project workspaces, validation, planning, financial modelling, business creation tools, community and marketplace capabilities. Do not describe planned features as live until implemented, tested, and deployed.

## Current engineering state — 2026-12-04

### Multi-project workspace

- PR #42: https://github.com/bnexora7-eng/nexora-business/pull/42
- Branch: `feature/alpinoss-multi-project-workspace`
- Status at last check: open, draft, not merged.
- Adds owner-scoped projects, tasks, assumptions, evidence, export, API documentation, web UI and mobile integration.
- Existing legacy `/v1/business/workspace` endpoints are retained for compatibility.
- CI runs associated with the checked PR head completed successfully: API tests, backup runtime checks, mobile checks, Android validation and installable APK workflow.
- This is not a production deployment. Do not claim the new workspace is live.

### Backup and restore

- PR #43: https://github.com/bnexora7-eng/nexora-business/pull/43
- Branch: `docs/alpinoss-backup-restore-20261204`
- Status at last check: open, draft, not merged.
- Backup release: `nexora-backup-20261204T042925Z`
- Encrypted asset: `nexora-20261204T042925Z.dump.enc`
- SHA-256: `9ddf14d96e4291c974a011c0782b595cac155adf4ce134e940b9f09655e33312`
- Size: 43,711 bytes.
- Restore workflow run: 47336880242; job 145054413903 reported success.
- The disposable PostgreSQL 18 restore validated OIDC access, private asset retrieval, manifest/hash validation, AES-256-GCM decryption, archive validation, pg_restore and schema validation; 14 application tables and 34 indexes were found.
- This restore test did not use or modify production.

### Production database deadline

- Known database: `nexora-business-db`, PostgreSQL 18 Free, Frankfurt.
- Project documentation records expiry on **2026-12-12 14:31:31 UTC**.
- Free database has a 14-day grace period before deletion; confirm current Render terms and exact resource state before acting.
- A successful backup restore is necessary but does not itself migrate production.
- Render connector last returned no visible services or PostgreSQL instances in the selected workspace. This is an access/visibility limitation, not proof of deletion.
- Do not create duplicate Render resources or paid services without explicit owner approval.
- Do not run `restore-to-neon.yml` as a casual test; it changes the target data.

## Operating rules for all future work

1. At the end of every meaningful work session, update this continuity record or a linked focused runbook.
2. Commit source changes to a named branch and open a draft PR. Never merge or deploy without explicit approval.
3. Record exact commit SHA, PR URL, CI run IDs and outcomes, backup artifact name/hash, and known limitations.
4. Run and verify backups on a schedule; keep encrypted artifacts in the private backup repository.
5. Periodically test restore into an isolated disposable database. Never use production as a restore target for a test.
6. Maintain at least one independently accessible copy of critical documentation and recovery instructions.
7. Do not put credentials or encryption secrets in continuity documents. Use approved secret stores and short-lived identity-based access where possible.
8. Clearly distinguish **implemented**, **tested**, **deployed**, and **planned**.
9. Before any destructive, production, paid, account, or irreversible action, obtain explicit owner approval.
10. When resuming after a ChatGPT account or conversation loss, read this file, the linked PRs and runbooks first; then inspect current repository and infrastructure state before taking action.

## Session closeout template

- Date/time:
- Objective:
- Changes made:
- Repository / branch / PR:
- Commit SHA:
- CI runs and results:
- Backup artifact and SHA-256:
- Restore test and target:
- Production changes (must be explicitly approved):
- Open risks and deadlines:
- Next safe actions:

## Immediate next actions as of 2026-12-04

1. Continue free, non-production implementation and verification.
2. Inspect and resolve any remaining mobile dependency audit/security findings without blindly upgrading dependencies.
3. Reconfirm the latest backup workflow, artifact and isolated restore result.
4. Before 2026-12-12, decide and explicitly authorize a database migration or paid retention option; do not allow the expiry date to pass without an owner-reviewed recovery plan.
5. Verify the actual Render service/database identifiers and access using the owner-controlled Render dashboard or a properly authorized integration.
