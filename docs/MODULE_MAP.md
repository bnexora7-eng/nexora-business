# ALPINOSS — module map and ownership

**Purpose:** establish one consistent module vocabulary across the web workspace, API and mobile app. This is the target ownership map; it is not a claim that every module is already implemented or fully separated in code.

## Canonical product modules

| Module | Responsibility | Authoritative owner | Current boundary / limitation |
|---|---|---|---|
| Identity & Access | Registration, verification, login, sessions, password reset, account deletion, authorization | API `auth` | Session creation/lookup and IP rate limiting are in `src/domains/auth/sessions.js`; registration, verification, login, password reset and logout are in `src/domains/auth/handlers.js`; safe account deletion and provider reconciliation are in `src/domains/auth/account-deletion.js` |
| Business Workspace | User workspace data, business profile and project planning | API `business` | Authenticated workspace handler is in `src/domains/product/handlers.js`; AI planning and quota enforcement are in `src/domains/business/ai-plan.js`; provider access remains disabled without server key and budget |
| Community | Member posts and community interactions | API `community` | Basic read/publish handler extracted to `src/domains/product/handlers.js`; advanced social features are partial |
| Marketplace | Service listings and discovery | API `marketplace` | Basic listing handler extracted to `src/domains/product/handlers.js`; checkout, escrow, payouts and disputes are not implemented |
| Quotations | Scope, quote creation, approval and expiry | API `quotations` | Customer/operator read, create and approve handlers extracted to `src/domains/quotations/handlers.js`; final business/legal readiness is separate |
| Payments | Provider checkout and webhook lifecycle for approved quotations | API `payments` | Mollie checkout, legacy subscription retirement, webhook and status handlers are in `src/domains/payments/handlers.js`; fail-closed and live checkout remains disabled |
| Payment Integrity | Signed provider events, deterministic screening, duplicate/idempotency handling | API `payment-integrity` | Event and public-demo handlers are in `src/domains/payment-integrity/handlers.js`; prototype only, not certified fraud detection or payment processing |
| Notifications | Verification, password-reset and transactional messages | API `notifications` | Provider configuration and sender verification are outstanding |
| Rewards | Participation points and challenges | Product domain; implementation status to be validated before activation | Do not award or promise monetary value |
| Mobile Shell | Native navigation and client-side presentation | Expo client | Must call shared API; no privileged business logic |
| Public Website | Public marketing, information and entry points | Static web client | Published separately from the API |

## Rules for module consistency

1. Use the canonical names above in code, API docs, navigation labels and release notes.
2. Keep authentication and authorization in the API. A hidden UI element is not an access-control boundary.
3. Keep one owner for each domain's write operations and persistent records.
4. Cross-module workflows call an explicit service interface; they do not import another module's repository or issue ad-hoc SQL against its tables.
5. Shared code is limited to cross-cutting infrastructure. Avoid a generic `utils` layer that becomes a second home for business rules.
6. Keep the web and mobile clients thin. They may format data and manage view state but cannot decide authoritative prices, permissions, payment status or entitlements.
7. Mark unavailable functionality explicitly in the UI and API. A concept screen or demo interaction is not proof of a backend capability.

## Current code boundaries

The API composition root is `payment-integrity-api/src/server.js`. Cross-cutting HTTP concerns now live under `src/platform/http/` (`create-server.js`, `routes.js`, `request.js`). Community, Marketplace and Business Workspace handlers are grouped under `src/domains/product/handlers.js`; Business Studio AI planning is in `src/domains/business/ai-plan.js`; quotation lifecycle handlers are in `src/domains/quotations/handlers.js`; signed provider-event screening and demo handlers are in `src/domains/payment-integrity/handlers.js`; session and rate-limit services are in `src/domains/auth/sessions.js`; account auth route handlers are in `src/domains/auth/handlers.js`; account deletion/reconciliation is in `src/domains/auth/account-deletion.js`; Mollie payment lifecycle handlers are in `src/domains/payments/handlers.js`; encrypted backup, restore and operational preflight are in `src/domains/operations/backup.js`. These modules receive database, authentication and transport dependencies through injection. Identity primitives (`auth.js`), email delivery (`email.js`) and Payment Integrity rules (`screening.js`) remain separate. `server.js` is now the composition root and process lifecycle coordinator, retaining only shared request adapters/guards and startup/shutdown orchestration.

## Incremental consolidation sequence

- **Stage A — vocabulary and contracts:** this module map, architecture baseline and shared API contract are the source of truth.
- **Stage B — API seams:** complete for the existing API domains. HTTP transport, route resolution, request utilities, product handlers, Business Studio AI/quota logic, quotations, payments, Payment Integrity events, authentication/session/account-deletion and backup/restore operations are separated behind injected dependencies. The API composition root wires these modules without changing the deployed service.
- **Stage C — client alignment:** remove duplicated client-side business rules and make web/mobile consume the same OpenAPI contract.
- **Stage D — enforcement:** add contract tests and dependency-boundary checks to CI.
- **Stage E — retire legacy names:** remove legacy Nexora identifiers only after confirming they are not required by deployed Render resources, environment variables, database names, URLs, app identifiers or historical recovery workflows.

No database rename, URL change, route removal or Render resource rename is included in this baseline.
