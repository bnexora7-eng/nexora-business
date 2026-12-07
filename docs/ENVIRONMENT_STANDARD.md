# ALPINOSS — environment and configuration standard

**Status:** environment baseline. Local and CI are defined; a separately provisioned staging environment is not currently confirmed. Production references describe the existing services and do not authorize changes to them.

## Environment matrix

| Environment | Purpose | Services / data | Rules |
|---|---|---|---|
| Local development | Developer iteration | Local Node.js API and disposable PostgreSQL; Expo/web clients | Use synthetic data and local-only credentials; never copy production secrets or customer data |
| CI | Repeatable automated verification | GitHub Actions, Node.js 22, PostgreSQL 18 service container | Fresh database per run, test-only credentials, no production secrets, deterministic tests |
| Staging (target; not confirmed provisioned) | Pre-release end-to-end validation | Isolated API, isolated PostgreSQL and test provider accounts | Must be separately provisioned and approved; never point staging at production DB |
| Production (existing, pre-production service) | Public prototype operation | GitHub Pages web, Render API and current Render PostgreSQL | Treat as pre-production; no real payments; no schema or infrastructure change without owner approval |

## Version baseline

- API runtime: Node.js 22 (package minimum remains Node.js 20+ until the codebase is formally raised).
- API dependency installation: `npm ci` using the committed `payment-integrity-api/package-lock.json`.
- Database compatibility baseline: PostgreSQL 18. CI and the API integration workflow use PostgreSQL 18.
- Mobile: Expo SDK 54, React Native 0.81 and TypeScript 5.9 as pinned in `mobile/package.json`.
- Keep runtime versions and database major versions aligned across CI and the deployment build. Any intentional difference must be documented and tested.

## Configuration rules

- Keep variable names and safe defaults documented in `payment-integrity-api/.env.example`.
- Validate required configuration at process startup; fail closed when a required secret or safety setting is missing.
- Secrets are set in the hosting provider's private environment configuration or GitHub Actions secrets. Never commit actual values, print them in logs, expose them to browser bundles or place them in mobile `EXPO_PUBLIC_*` variables.
- `EXPO_PUBLIC_*` variables are public build-time configuration only (for example, the API base URL). They are never secret storage.
- Local environment files must be ignored by Git. Share only redacted examples.
- Keep environment-specific origins, database URLs, provider credentials and signing keys separate.
- Keep payment flags disabled by default in every environment. Enabling them requires completed release gates and explicit owner approval.
- AI provider access requires a server-side key and an explicit budget. Do not put AI keys in web/mobile clients.
- Use synthetic test accounts and data in CI; tests must not call live payment providers or send real customer email.

## Required environment file policy

- `.env.example`: names, purpose and safe placeholders only; no usable credentials.
- `.env` / `.env.local`: developer-only, ignored by Git.
- CI variables/secrets: scoped to the workflow and environment; test credentials only.
- Render environment: production service configuration, owner-managed; do not export or overwrite as part of routine code changes.
- Mobile public variables: API URL and other non-sensitive build-time settings only.

## CI gates

1. Install the API from the lockfile with `npm ci`.
2. Run unit and PostgreSQL integration tests against PostgreSQL 18.
3. Parse/validate the OpenAPI contract.
4. Run mobile TypeScript checks when mobile files change.
5. Keep deployment workflows separate from pull-request validation. A pull request must not deploy production.
6. A successful CI run is evidence for that commit and those tests only; it is not a production-readiness certification.

## Staging acceptance checklist

Before calling staging available, provision it explicitly and verify:

- Separate API service and PostgreSQL instance; no production database URL reuse.
- Separate provider sandbox credentials, sender identity and callback URLs.
- CORS/origin allow-list restricted to staging domains.
- Test data and reset/cleanup procedure.
- Health and readiness checks, structured logs and alert routing.
- Backup/restore rehearsal and rollback plan.
- No production payment flags, customer data or production secrets.

## Production change control

This baseline does not change Render resources, database plans, credentials, DNS, payment flags, production data or deployed services. Any such change requires a separate, specific owner decision. Back up and verify the database before schema migrations; test restoration independently before relying on it.
