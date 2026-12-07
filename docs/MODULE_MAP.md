# ALPINOSS — module map and ownership

**Purpose:** establish one consistent module vocabulary across the web workspace, API and mobile app. This is the target ownership map; it is not a claim that every module is already implemented or fully separated in code.

## Canonical product modules

| Module | Responsibility | Authoritative owner | Current boundary / limitation |
|---|---|---|---|
| Identity & Access | Registration, verification, login, sessions, password reset, account deletion, authorization | API `auth` | Implemented routes exist; delivery and end-to-end operational checks remain |
| Business Workspace | User workspace data, business profile and project planning | API `business` | Basic authenticated save/load exists; live AI planning is disabled |
| Community | Member posts and community interactions | API `community` | Basic authenticated publishing exists; advanced social features are partial |
| Marketplace | Service listings and discovery | API `marketplace` | Basic listing operations exist; checkout, escrow, payouts and disputes are not implemented |
| Quotations | Scope, quote creation, approval and expiry | API `quotations` | Quote workflow exists; final business/legal readiness is separate |
| Payments | Provider checkout and webhook lifecycle for approved quotations | API `payments` | Fail-closed; live checkout remains disabled |
| Payment Integrity | Signed provider events, deterministic screening, duplicate/idempotency handling | API `payment-integrity` | Prototype/scaffold; not certified fraud detection or payment processing |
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

## Incremental consolidation sequence

- **Stage A — vocabulary and contracts:** this module map, architecture baseline and shared API contract are the source of truth.
- **Stage B — API seams:** extract route handlers and domain services from the current API composition file one domain at a time, retaining current endpoint behaviour.
- **Stage C — client alignment:** remove duplicated client-side business rules and make web/mobile consume the same OpenAPI contract.
- **Stage D — enforcement:** add contract tests and dependency-boundary checks to CI.
- **Stage E — retire legacy names:** remove legacy Nexora identifiers only after confirming they are not required by deployed Render resources, environment variables, database names, URLs, app identifiers or historical recovery workflows.

No database rename, URL change, route removal or Render resource rename is included in this baseline.
