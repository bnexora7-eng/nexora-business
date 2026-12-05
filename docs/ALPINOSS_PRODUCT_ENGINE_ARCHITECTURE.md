# ALPINOSS Product Engine Architecture

**Status:** Product architecture proposal; not a claim of implemented functionality  
**Date:** 4 December 2026  
**Owner:** ALPINOSS BUSINESS

## 1. Product north star

ALPINOSS is an execution system that helps a person turn an idea into a validated, operating project or business. It must not stop at generating advice or documents. It should preserve context, identify the next useful action, help the user complete it, capture evidence of the result, and adapt the plan.

Core journey:

**Idea → Understand → Validate → Plan → Create → Act → Learn → Grow**

The system must work for people with different levels of experience, budgets, time, skills, languages and access to resources. It must never assume that a user has capital, a registered company, a team or technical knowledge.

## 2. Product principles

1. **Execution over content generation.** Every major recommendation should resolve into a concrete action, an owner, an expected outcome and a way to verify completion.
2. **Evidence before confidence.** Separate user-provided facts, verified external evidence, assumptions, estimates and AI-generated hypotheses. Never present an estimate as a verified fact.
3. **Adaptive guidance.** Tailor the sequence and difficulty of work to the user's stated budget, available time, skills, country and project stage. Ask only for information needed for the next decision.
4. **User ownership and portability.** Users can inspect, export and retain their project data. A paywall must not erase or hold existing work hostage.
5. **Privacy by default.** Project data is private to its owner. Apply authorization on the server for every read and write; minimize collected data and keep secrets out of source control.
6. **Human control.** External actions with financial, legal, public or irreversible impact require explicit user confirmation.
7. **Honest monetization.** Explain limits before use. A limit can stop additional metered work, but never silently remove access to saved projects, history or export.
8. **Incremental delivery.** Ship narrow, testable capabilities. Do not label roadmap items as live features.

## 3. The engine: connected product capabilities

### A. Project Graph — the durable source of truth

Each project should have:
- an owner and project identity;
- a short brief and intended outcome;
- lifecycle stage and current status;
- goals, milestones and tasks;
- assumptions and validation experiments;
- evidence records with source, date and confidence;
- decisions, alternatives and rationale;
- generated assets and version history;
- activity events and next recommended action.

The graph links these records rather than storing the project as one unstructured AI conversation. Every record must be owner-scoped. Project export must include enough structure to reconstruct the project elsewhere.

**Existing foundation:** the multi-project workspace PR #42 introduces owner-scoped projects, briefs, stages, tasks, assumptions, evidence and JSON export. Treat that as a foundation pending review and merge, not as a production capability.

### B. Journey Orchestrator — chooses the next useful step

The orchestrator evaluates:
- the user's stated outcome and constraints;
- current project stage;
- incomplete prerequisites;
- quality and freshness of evidence;
- previous actions and outcomes;
- available product capabilities and usage limits.

It returns one primary next action, why it matters, expected effort, required inputs and a completion test. It should not overwhelm the user with a long generic checklist.

Recommendations must be explainable. Users can reject, defer or edit a recommendation, and the system records that choice.

### C. Validation Engine — tests demand, not just ideas

For each important assumption:
1. State the assumption in measurable terms.
2. Identify the cheapest credible test.
3. Define the target respondent or evidence source.
4. Create an interview, landing-page, prototype or competitor-research task.
5. Capture raw observations and source links.
6. Compare results with a pre-defined success threshold.
7. Update confidence and recommend continue, revise or stop.

AI-generated market sizing and competitor claims must be labelled estimates until supported by reliable sources. The system must not invent customer interviews, market data or evidence.

### D. Action and Asset Studio — turns decisions into work products

Generate and maintain practical assets from approved project context: customer interview scripts, value propositions, offer drafts, landing-page copy, project plans, budget models, outreach drafts and operating checklists.

Each asset should show its inputs, creation date and status (draft, reviewed, approved, superseded). Sending messages, publishing pages, making purchases or changing external systems requires explicit confirmation.

### E. Learning and Continuity Layer

Capture what happened after an action:
- outcome and evidence;
- time and cost spent;
- blockers;
- user feedback;
- lessons and changed assumptions.

Use these events to improve the next recommendation. Provide a clear project timeline, decision log, export and recoverable version history. Do not imply that ChatGPT conversation memory is the only project backup.

### F. Smart Conversion Engine — transparent entitlement control

Monetization is a separate policy layer, not a hidden influence on product advice.

It may consider a published allowance, metered resource consumption and access to a clearly described advanced capability. It must:
- disclose the limit and what counts toward it;
- show remaining allowance where practical;
- warn before a consequential limit is reached;
- explain the paid capability and price before purchase;
- stop only the metered/paid action when the limit is reached;
- preserve read access to existing projects, history and export;
- avoid fake urgency, deceptive scarcity and manipulative timing;
- provide a clear route to support or correction for usage disputes.

No final prices, billing interval or paid entitlement model are approved by this document. Those require cost analysis, market validation and a separate product-owner decision.

## 4. Shared platform services

The capabilities above depend on common services:
- identity, authentication, account recovery and session management;
- authorization and tenant isolation;
- project and event persistence;
- evidence/source registry;
- AI provider gateway with model selection, budget controls and timeouts;
- job queue for long-running research or asset generation;
- notifications and user approvals;
- export, backup and tested restore;
- observability, audit events, abuse prevention and rate limits;
- localization and country-specific guidance boundaries.

AI calls must be server-side. Never expose provider keys to web or mobile clients. Apply per-user and per-project budgets, idempotency for retried jobs, and safe handling of untrusted external content.

## 5. Suggested architecture boundaries

Keep the existing web and Android clients as presentation layers. Route protected operations through authenticated APIs. The backend owns authorization, entitlement decisions, AI orchestration, persistence and audit events.

Suggested logical modules (these are boundaries, not a mandate to create microservices immediately):
1. Identity & Access
2. Project Core
3. Journey Orchestrator
4. Research & Evidence
5. Action & Asset Generation
6. Learning & Activity
7. Entitlements & Billing
8. Integrations & Approvals
9. Backup, Export & Recovery

Start as a modular backend using the existing deployment shape. Split services only when measured scale, isolation or operational needs justify the additional complexity.

## 6. Delivery sequence

### Phase 0 — stabilize the foundation
- Review and reconcile the existing product brief, project status and architecture documents.
- Review PR #42 workspace schema, ownership rules, migration and integration tests.
- Verify current API, web and Android behavior against the same project contract.
- Confirm database backup and restore, and resolve the Render database expiry before 12 December 2026.
- Do not merge or deploy without the required review and explicit owner approval.

### Phase 1 — useful first-time journey
- First-run project creation and guided brief.
- Project stage, one goal and a small set of actionable tasks.
- One clear next action with explanation and completion criteria.
- Persistent save/load and project export.
- Usability test with 5–10 target users before expanding scope.

### Phase 2 — evidence-backed validation
- Assumption register and experiment workflow.
- Source-linked research records and confidence labels.
- Interview guide and results capture.
- Simple decision report: continue, revise or stop.

### Phase 3 — execution assets and learning
- Generate editable assets from approved project context.
- Track action outcomes, blockers, costs and lessons.
- Timeline and decision history.
- Verify that recommendations change when evidence changes.

### Phase 4 — controlled AI and monetization
- Add an AI provider gateway with explicit budgets and usage accounting.
- Test output quality, latency, cost and failure handling.
- Define free allowances and paid entitlements only after cost and user research.
- Implement transparent limits and preserve data access/export.

### Phase 5 — expansion
- Country-specific workflows, beginning with a validated Netherlands use case.
- Carefully scoped integrations and human approval gates.
- Community and Marketplace connections where they directly help users execute.
- Mobile parity and additional languages.

## 7. MVP acceptance criteria

The first meaningful ALPINOSS MVP is not accepted until a new user can:
1. Create a private project and describe a concrete outcome.
2. See a stage and a single recommended next action with a reason.
3. Turn that recommendation into a task and mark the outcome.
4. Record at least one assumption and attach evidence to a test.
5. Return later and find the project, history and next step intact.
6. Export their project data in a documented format.
7. Confirm that another account cannot read or modify the project.
8. Understand which functions are live, limited, experimental or unavailable.

Measure activation, time to first completed action, weekly return, experiment completion, evidence quality, project export success, AI cost per successful outcome and paid conversion only after a transparent offer is shown.

## 8. Explicit non-goals for the first release

- A fully autonomous AI founder that makes legal, financial or public decisions without approval.
- Guaranteed business success, guaranteed funding or guaranteed customer demand.
- Unverified legal, tax or compliance advice.
- A large marketplace before there is verified user demand and safe transaction infrastructure.
- Hidden behavioural manipulation or paywalls that lock existing user data.
- Premature microservices, complex agent swarms or expensive infrastructure without demonstrated need.

## 9. Current truth and release discipline

The repository currently describes a pre-production prototype with partial account, Community, Marketplace and Business Workspace functionality. The Payment Integrity demo is synthetic and deterministic; it is not live payment processing or a validated fraud model. Live AI connectivity and production payment readiness are not established.

The multi-project workspace and other open pull requests are proposals or branch changes until reviewed, merged and deployed. CI success verifies only the tested commit and workflow scope.

This architecture is a product direction and delivery plan. It does not itself implement or activate the capabilities described above.
