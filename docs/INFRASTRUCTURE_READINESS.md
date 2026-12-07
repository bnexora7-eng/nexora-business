# ALPINOSS — Infrastructure readiness and continuity

**Review date:** 7 December 2026  
**Status:** PRE-PRODUCTION. Production data is not cleared for launch or paid workloads.

This runbook records the verified Render deployment, database continuity deadline, backup evidence, and release checks. It distinguishes existing resources from proposed resources; it does not provision, upgrade, migrate, or deploy infrastructure.

## 1. Current Render resources

| Resource | Verified state | Operational note |
|---|---|---|
| Render PostgreSQL `nexora-business-db` | PostgreSQL 18, Frankfurt, Free, available | Expires 12 Dec 2026 at 14:31:31 UTC (15:31:31 Netherlands time) unless the owner changes the plan or otherwise preserves the data |
| API `nexora-payment-integrity-api` | Web service, Docker, Frankfurt, Free, one instance, live | Repository `bnexora7-eng/nexora-business`, branch `main`, health check `/ready` |
| Public site | GitHub Pages | Separate from the Render API and database |
| Render staging project/environment | Not present in the inspected workspace | Do not describe staging as deployed or tested |

The Render Blueprint `render.yaml` currently declares the API and PostgreSQL on the Free plan. This file reflects the existing configuration; it is not evidence that the database has been renewed.

## 2. Database continuity — owner action required

The Free PostgreSQL resource has a fixed expiry and does not provide the durable automated-backup/PITR guarantees required for a production database. The expiry is the critical infrastructure deadline.

Before **12 December 2026, 14:31:31 UTC**, the owner must explicitly choose and confirm one of these paths:

1. Upgrade the existing database to the smallest suitable paid plan in Render, after checking the final monthly price, billing method and retention terms in the dashboard; or
2. If the paid plan is not acceptable, perform a separately planned export and restore into a durable database before the expiry.

No plan change, payment, new database creation, restore, or data migration is authorized by this runbook. Do not delete or replace the current database.

### Backup evidence

- Encrypted backup on 5 Dec: `nexora-20261205T041723Z.dump.enc`; SHA-256 `024be64aeec9fb1056de0dd0d4d6b8d74becf00e1814f9cb500dcf403aa96ea7`.
- Full isolated restore on 5 Dec passed against disposable PostgreSQL 18: 14 application tables and 34 indexes verified; production was not modified.
- Render reported the scheduled encrypted backup job succeeded on 6 Dec at 04:09:39 UTC; GitHub Actions confirmed encrypted upload and read-back verification.
- A successful 7 Dec backup has not been independently confirmed in the inspected evidence. Do not assume that the scheduled run succeeded until its workflow result and artifact verification are checked.

The active backup path is the GitHub Actions schedule in `.github/workflows/backup-schedule.yml` (03:17 UTC daily), which invokes the existing Render API. The inactive `render-backup.yaml` Blueprint is not the active scheduler and must not be provisioned as a duplicate.

## 3. Deployment topology and runtime contract

Current deployment is intentionally a single Docker-based API service plus the static GitHub Pages site. The API uses the existing Render PostgreSQL connection. No staging service or separate staging database was found in the selected Render workspace.

Runtime contract:
- Container base: Node.js 22 Alpine.
- API tests and deployment checks: Node.js 22.
- PostgreSQL integration checks and backup tools: PostgreSQL 18.
- Render API health check: `/ready`; it must return HTTP 200 with `status=ready` and `database=connected`.
- `/health` is a liveness/status endpoint; it is not a substitute for the database readiness check.
- Live payments and one-off checkout remain disabled.
- Production changes require a reviewed PR and explicit owner approval. Do not infer that a successful CI run deploys a new staging environment.

The GitHub Pages deployment workflow has been aligned with the API CI contract: PostgreSQL 18, Node.js 22 and `npm ci`. This avoids the previous split where the API test workflow used PostgreSQL 18/Node 22 but the Pages deployment workflow ran PostgreSQL 16/Node 20 with `npm install`.

## 4. Verification and monitoring

Existing automated controls:
- `.github/workflows/api-tests.yml`: PostgreSQL 18 integration suite, Node.js 22, `npm ci`, OpenAPI syntax validation and production dependency audit.
- `.github/workflows/render-smoke-test.yml`: waits for the deployed Render API and checks database readiness.
- `.github/workflows/production-smoke-monitor.yml`: scheduled API/database readiness and public legal/account-page checks.
- `.github/workflows/backup-api-runtime-check.yml` and `.github/workflows/backup-runner-check.yml`: Docker runtime, PostgreSQL 18 tools, encrypted backup and restore safety checks.
- `.github/workflows/backup-schedule.yml`: authenticated preflight, single-flight backup trigger and encrypted artifact read-back.

A CI success is evidence only for the checks executed in that run. It is not proof of a current production backup, successful paid-plan renewal, live email delivery, a staging deployment, or production readiness.

### Manual release procedure

1. Confirm the Render PostgreSQL resource is still `available` and its expiry/plan are acceptable.
2. Confirm `/ready` returns HTTP 200 and reports a connected database.
3. Confirm the latest scheduled backup workflow succeeded and the encrypted artifact passed read-back verification.
4. Confirm a recent isolated restore test succeeded before any production schema migration.
5. Confirm the Render API deployment is live and the expected commit SHA is deployed.
6. Confirm live payment flags remain disabled until all payment, legal and provider gates are approved.

## 5. Outstanding infrastructure gates

- **Critical — database durability:** owner must approve a paid plan or a separately scoped migration before the 12 Dec expiry. This cannot be completed without an explicit billing/data decision.
- **Staging:** no staging project, service or database currently exists in the inspected Render workspace. A staging environment needs a separate scope, cost decision and data-isolation design before provisioning.
- **Production deployment:** the existing API is live on the Free plan; a successful CI check does not change its plan or deploy unmerged PR code.
- **Backup evidence:** verify the 7 Dec scheduled run and keep a dated record of the artifact hash and restore result.

## 6. Safety boundaries

This work does not change Render resources, plans, payment methods, secrets, IP allowlists, production data, database schema, DNS, live-payment flags or deployed services. Do not open the database IP allowlist to the public internet to make an external diagnostic tool connect; preserve the current restricted access model.
