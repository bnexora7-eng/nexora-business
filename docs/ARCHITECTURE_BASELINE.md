# ALPINOSS — architecture baseline

**Status:** Proposed engineering baseline for the current pre-production platform. This document describes the existing system and the target architecture; it does not claim that the target refactor or a production launch is complete.

## 1. System boundary

This repository is one ALPINOSS product workstream. Its deployable parts are:

- **Web experience:** static HTML, CSS and JavaScript published through GitHub Pages.
- **Application API:** Node.js 22+ service in `payment-integrity-api/`, hosted separately on Render.
- **Data store:** PostgreSQL 18 for accounts, workspace data, community/marketplace records and API operations.
- **Mobile client:** Expo SDK 54 / React Native / TypeScript in `mobile/`; it consumes the same API contract and must not own business rules or secrets.
- **Payment Integrity demo:** synthetic-data demonstration only. It is not a payment processor and is not the production system of record.
- **Automation:** GitHub Actions for tests, deployment checks, backups and operational monitoring.

The public web demo, account API and mobile application are distinct clients/services. They must not be described as one already unified production deployment.

## 2. Target architecture

Use a **modular monolith** for the application API as the default target. Keep one deployable API and one PostgreSQL database while enforcing explicit domain boundaries in code. Do not introduce microservices, extra databases, queues or paid infrastructure without a measured need and owner approval.

Logical flow:

`Web / Mobile clients -> versioned HTTP API -> domain modules -> shared infrastructure adapters -> PostgreSQL / approved external providers`

Cross-cutting infrastructure (configuration, authentication/authorization, validation, logging, rate limiting, database access and error mapping) belongs in shared platform code. Domain modules own their rules and persistence operations. Modules communicate through explicit service functions; one module must not reach into another module's internal tables or files.

## 3. API code organisation target

Current implementation and incremental destination:

\`\`\`text
payment-integrity-api/
  src/
    server.js               # composition root, process startup and graceful shutdown
    platform/
      http/                 # server transport, route matching and request utilities
    domains/
      auth/                 # sessions, account routes and safe account deletion
      business/             # Business Studio AI planning and quota enforcement
      product/              # Community, Marketplace and Business Workspace handlers
      quotations/           # quote lifecycle handlers
      payments/             # Mollie checkout and webhook lifecycle
      payment-integrity/    # signed provider events and isolated demo handlers
      operations/           # encrypted backup and restore operations
    migrations/             # database schema/migrations
  test/
    unit/
    integration/
    contracts/
\`\`\`

The current code has separate domain modules for these areas. \`server.js\` composes them and retains the shared Mollie request adapter, operator authorization and cross-domain \`requireUser\` guard. Further separation of those shared adapters is incremental work, not a reason to split the deployable API into microservices.

## 4. Client boundaries

- Web and mobile clients render UI, collect input and call documented API endpoints.
- The API is authoritative for identity, permissions, validation, pricing, feature availability, idempotency and state transitions.
- No client may contain database credentials, provider secrets, admin tokens or backup keys.
- Both clients use the same API origin contract and versioned endpoint definitions. OpenAPI is the contract source; update it with endpoint changes and verify it in CI.
- Client-specific presentation may differ; business logic must not be independently reimplemented in web and mobile.

## 5. Data and security boundaries

- PostgreSQL is the authoritative store for durable application state.
- Domain ownership is explicit: auth owns identity/session records; business owns workspace records; community owns posts/interactions; marketplace owns listings; quotations/payments own quote and payment lifecycle; Payment Integrity owns provider-event screening and idempotency.
- Cross-domain operations use service-level interfaces and transactions where atomicity is required.
- Use least privilege, server-side authorization, bounded inputs, parameterized SQL, safe error responses and structured logs without secrets or unnecessary personal data.
- Payment features remain fail-closed. No live payments, payouts, escrow or real financial data are enabled by this architecture baseline.
- Database migrations require a verified backup, review, rollback/recovery plan and explicit release approval.

## 6. Architecture decisions

1. **One modular API first:** simpler deployment and operations while the product is early-stage.
2. **One shared API contract:** web and mobile clients must not drift.
3. **PostgreSQL remains the system of record:** do not duplicate durable state in clients or demo memory.
4. **No production coupling to the demo:** synthetic demo paths remain isolated from real customer workflows.
5. **Explicit environments:** local, CI, staging and production have separate credentials and data.
6. **Incremental migration:** no route, schema or production change is made merely to satisfy folder naming.

## 7. Definition of done for architecture work

- Every domain has a named owner, public service interface and data ownership boundary.
- API route composition is separate from domain rules and database adapters.
- Web and mobile consume the same versioned API contract.
- Automated checks cover module boundaries, API contract validity and cross-module integration.
- A deployment can be rolled back without data loss; database changes have tested recovery procedures.
- Production readiness is assessed separately from architecture documentation.
