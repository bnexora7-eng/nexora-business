# ALPINOSS — From Idea to Action: Product Blueprint

**Status:** Product direction agreed; implementation specification for planning and prioritisation.  
**Product stage:** Pre-production. This document describes the intended experience, not a claim that every feature is already available.  
**Canonical product name:** ALPINOSS. Historical repository/service identifiers may still contain older names during a controlled migration.

## 1. Product mission

ALPINOSS helps people turn an idea into a real, testable project and make progress one practical step at a time.

The target user may have:
- an idea but no business or technical experience;
- a skill or service they want to turn into income;
- an early business that needs a clearer offer, customers or growth plan;
- limited time, money, confidence or access to professional advice.

The product must not assume that a user already knows how to write a business plan, build a website, research a market or calculate finances. It should explain unfamiliar terms in plain language and make the next action clear.

**Core promise:** Start with the idea and current situation. ALPINOSS helps clarify the goal, test assumptions, build a realistic plan and carry out the next steps. It must be honest about uncertainty and distinguish guidance from completed work.

## 2. Product principles

1. **Accessible from zero:** no business vocabulary or prior experience required.
2. **Action over paperwork:** every planning step should lead to a decision, test or concrete task.
3. **User control:** the user owns their idea, data, choices and project. AI suggestions are proposals, not automatic decisions.
4. **Realistic and transparent:** show assumptions, sources, estimates, risks and unknowns. Never promise success, customers, income or funding.
5. **Small steps:** adapt the plan to the user's budget, time, skills and location; do not overwhelm beginners.
6. **Privacy by design:** collect only data needed for a feature, explain why it is needed, and provide export and deletion paths.
7. **Human support where needed:** legal, tax, regulated financial, safety and other specialist decisions must be clearly signposted rather than presented as definitive professional advice.
8. **Inclusive community:** enable constructive feedback and collaboration without exposing private project information by default.
9. **No forced subscription:** current commercial direction is free accounts and separately scoped one-time services; do not introduce recurring membership or automatic checkout without a new owner decision.
10. **Honest release status:** prototype, preview, beta and production capabilities must be labelled accurately.

## 3. The first-user journey

### Step 1 — Welcome and choose a starting point

Ask in plain language: “What would you like to achieve?”

Starting paths:
- I have a new idea.
- I want to start a small business.
- I already have a business and want to improve it.
- I have a skill or service I want to offer.
- I am not sure yet; help me discover an idea.

Allow a user to skip questions and return later. Do not require sensitive personal information to begin.

### Step 2 — Understand the idea

Use a guided conversation to capture:
- what the user wants to offer or change;
- who might benefit;
- what problem it solves;
- what the user already has (skills, tools, experience, contacts);
- where they intend to operate;
- available time and approximate starting budget, if they choose to share it;
- what success would look like to them.

Generate a short editable idea summary. Ask the user to confirm or correct it before treating it as the project brief.

### Step 3 — Check whether the idea is worth testing

Create a validation plan, not a false “idea score”. Help the user investigate:
- likely customer groups and their problems;
- existing alternatives and competitors;
- evidence of demand and unanswered questions;
- a low-cost way to speak to potential customers;
- the smallest useful test or prototype;
- major practical, operational, legal or regulatory risks.

Separate verified facts, estimates, hypotheses and questions. Cite sources for researched claims and show when information was checked. If evidence is weak, say so.

### Step 4 — Build a simple business model

Help define:
- customer and use case;
- product/service and value proposition;
- delivery method;
- pricing hypothesis;
- basic costs and resources;
- customer acquisition channels;
- key risks and dependencies.

Provide beginner-friendly explanations and editable examples. Avoid implying that a template is legal, tax or investment advice.

### Step 5 — Make a realistic action plan

Produce a prioritised plan with:
- first 3 actions;
- tasks for the next 7 days;
- milestones for 30 days;
- estimated effort and cost ranges where evidence permits;
- dependencies and risks;
- a clear “what to do next” action.

Let users mark tasks complete, pause, reorder or revise them. Recalculate the plan when assumptions change.

### Step 6 — Create practical assets

As the project matures, guide users through creating or drafting:
- a business name and positioning options;
- a clear offer and service description;
- customer interview questions;
- a basic budget and pricing worksheet;
- website structure and first-page copy;
- a simple marketing plan and first campaign;
- proposal, quotation and project brief drafts;
- an MVP feature list or prototype brief.

AI-generated material must be editable and labelled as a draft. Do not publish, send, purchase, deploy or contact third parties without the user's explicit approval.

### Step 7 — Continue, learn and grow

Keep a project workspace with:
- the confirmed idea and assumptions;
- research notes and source links;
- decisions and their dates;
- tasks, milestones and progress;
- draft assets and versions;
- risks and unresolved questions;
- a history of user-approved changes.

At check-ins, ask what happened, capture real-world feedback and update the plan. The user can export their work and delete their account under the platform's published process.

## 4. Core product modules

| Module | User outcome | Initial scope |
|---|---|---|
| Idea Guide | Turn an unstructured thought into a clear brief | Guided intake, editable summary, saved draft |
| Validation Lab | Find out what must be true before investing heavily | Customer hypotheses, competitor research, interview plan, evidence log |
| Business Builder | Shape an offer and simple business model | Customer, problem, offer, pricing assumptions, basic costs |
| Action Planner | Know what to do next | Tasks, milestones, due dates, progress and dependencies |
| Asset Studio | Create useful first business materials | Editable drafts, checklists, website outline and outreach templates |
| Project Workspace | Keep all work in one place | Projects, decisions, notes, files/links, versions and export |
| Community | Learn from and collaborate with others | Public profile and posts with privacy controls; no default access to private projects |
| Marketplace | Find or offer relevant services | Listings and enquiries first; no checkout, escrow or payouts until separately designed and approved |
| Learning Centre | Understand the process | Short guides, definitions, examples and contextual help |

The modules should be connected by one project record and a consistent navigation model, rather than feeling like unrelated tools.

## 5. MVP — the first useful release

The first release should prove one complete journey, not attempt to launch every module.

**MVP target:** a new user can create one idea project, turn it into a confirmed brief, identify the most important assumptions, create a small validation test, and leave with a prioritised action plan.

### MVP requirements

- Plain-language onboarding with a “not sure yet” route.
- Save and resume an incomplete project.
- Editable, user-confirmed idea brief.
- Structured assumptions and evidence log.
- A simple validation checklist and customer interview template.
- A 7-day action plan with task status.
- Basic cost/budget worksheet with clearly labelled estimates.
- Project workspace with exportable content.
- Privacy controls and account deletion consistent with platform policy.
- Helpful empty states, accessible mobile layout, clear error handling and recovery.
- No live paid AI dependency until a provider, budget cap, rate limits and owner approval are in place. A deterministic guided workflow should remain useful without AI.

### Explicit MVP exclusions

- Guaranteed business success, revenue or customer acquisition.
- Automatic company registration, tax filing or legal document submission.
- Automatic investments, loans, grants or funding applications.
- Automatic publication, outbound messaging, payments or purchases.
- Unmoderated sharing of private business plans.
- Automated legal, tax, financial or regulated professional decisions.
- Mandatory paid membership or subscription.

## 6. Trust, privacy and safety requirements

- Explain what information is saved and why at the point of collection.
- Do not ask for bank credentials, payment-card details, government identity documents or unrelated sensitive data for idea planning.
- Keep private project notes private by default. Community sharing must be a separate, explicit action with a preview of what will become public.
- Apply role-based access checks on the server; hiding a button is not access control.
- Use secure session handling, rate limits, audit events for security-sensitive changes and tested account recovery.
- Provide data export and a clear account/data deletion process.
- Avoid exposing whether another user has an account through registration or recovery responses.
- Treat AI output and external research as untrusted until checked; do not execute code, publish content or make external changes based only on model output.
- For market research, record source, access date, geography and confidence. Do not fabricate market size, competitor facts, citations or financial projections.
- Provide a report/appeal path for abuse in Community and Marketplace.

The existing account-protection proposal is tracked separately in PR #39. Its phone-verification groundwork is not yet wired into registration and is not active in production.

## 7. Success measures

Measure user progress and product quality, not vanity metrics alone.

**Activation**
- Percentage of new users who create and confirm an idea brief.
- Time from signup to first saved project.
- Percentage who complete at least one first action.

**User value**
- Percentage who complete a validation task.
- Percentage who return and update a project within 7 and 30 days.
- User-reported clarity about their next step.
- Percentage who export or reuse a project asset.

**Quality and trust**
- Accuracy and source coverage of researched claims in sampled reviews.
- Rate of plans containing unsupported estimates or unlabelled assumptions.
- Task completion and save reliability.
- Accessibility and mobile usability defects.
- Privacy/security incidents and time to resolve reports.

Do not optimise for time spent in the app if a user can achieve their goal faster.

## 8. Delivery sequence

### Phase 0 — Product foundation
- Confirm user journey, navigation and terminology.
- Map current frontend, backend, database and mobile capabilities to this blueprint.
- Identify existing reusable account, workspace and community functionality.
- Define data model, permissions, export/deletion and acceptance tests.
- Keep the production database recovery work as a separate critical operational priority.

### Phase 1 — Idea-to-action MVP
- Build the guided intake and editable idea brief.
- Persist project data safely.
- Add assumptions/evidence log, validation checklist and 7-day planner.
- Add export and mobile acceptance tests.
- Test the full journey with a small group using non-sensitive test data.

### Phase 2 — Research and business tools
- Add sourced market/competitor research with freshness and uncertainty labels.
- Add business model, pricing and cost worksheets.
- Add asset drafting and version history.
- Add optional AI only after budget and safety controls pass review.

### Phase 3 — Community and collaboration
- Add project-sharing permissions, collaboration invitations and moderation workflows.
- Keep public community content separate from private project data.
- Test abuse reporting, blocking and account recovery.

### Phase 4 — Services marketplace and scale
- Improve service listings, enquiries and matching.
- Design provider verification, disputes, refunds and payment compliance before any transactional marketplace.
- Add localisation, accessibility improvements and operational scaling based on measured demand.

## 9. Definition of done for the MVP

The MVP is not complete until:
- a first-time user can finish the idea-to-action journey on a mobile device without staff intervention;
- the project can be saved, reopened, edited and exported;
- the user can distinguish confirmed information from assumptions and estimates;
- tasks and milestones persist correctly across sessions;
- private project content is inaccessible to other users unless explicitly shared;
- account deletion and backup/restore behavior are tested;
- automated tests cover permissions, validation, failure paths and data integrity;
- the release is labelled accurately and has passed the required security, privacy and operational gates.

## 10. Product decision record

- **Decision:** ALPINOSS is intended to help ordinary people move from an idea to practical execution, including users who are starting without business experience.
- **Decision:** the core journey is Idea → Understand → Validate → Plan → Create → Act → Learn.
- **Decision:** the first MVP should focus on a complete idea-to-action journey rather than launching every ecosystem module at once.
- **Decision:** user control, privacy, honest uncertainty and no forced subscription are foundational product constraints.
- **Open for later validation:** first target user segment, initial launch geography/languages, which research sources and AI provider to support, and which user group to recruit for MVP testing.

This blueprint is a planning artifact. It does not by itself implement or activate the described functionality.


## 11. Verified implementation baseline and first engineering slice

The following baseline was checked against the repository's current default-branch source on 4 December 2026. It is separate from the intended product scope above.

### What exists today

- The web member workspace has Business, Technology, Marketplace and Community tabs. The business form saves a business name, tagline and goals/notes through the authenticated `/v1/business/workspace` API.
- The mobile Business Studio already presents a manual business-plan builder, a SWOT form and a seven-step execution checklist.
- The mobile manual planner creates a deterministic text plan from user-entered values. The SWOT screen creates a text report.
- The mobile save operation persists the project name, tagline and one combined notes/plan text field. On reload, those same saved fields are restored.
- The seven checklist completion states and separate SWOT input fields are held in component state; the current save request does not persist them as structured records.
- The mobile AI planner calls an authenticated API route, but the client checks server availability and disables the AI action when AI is not enabled. Live AI is not a current user capability.
- The feature matrix describes the workspace as limited: it is not yet a full business-management suite.

### Immediate product gap

A user can draft a basic plan, but cannot yet rely on ALPINOSS as a complete idea-to-action workspace: project facts, assumptions, validation evidence, individual tasks, milestones and progress are not yet stored as separate durable project data. The current mobile planner also begins with business-oriented fields; the agreed first-time experience needs an accessible “I have an idea / help me find an idea” entry point.

### Recommended first engineering slice

1. **Project model:** introduce an authenticated, owner-scoped project record with a stable project ID. A user must be able to create more than one project without overwriting a single shared workspace.
2. **Structured project brief:** persist the name, short description, customer hypothesis, problem, offer, location (only when relevant), optional budget/currency, stage and user-confirmed summary as separate validated fields.
3. **Assumptions and evidence:** store each assumption separately from evidence, with source, date checked, confidence/status and the user's notes. Do not label an untested hypothesis as a fact.
4. **Action tasks:** persist task title, description, status, optional due date, order and project ownership. Checklist completion must survive sign-out and device changes.
5. **Safe migration:** review current migrations and database expiry/recovery status before designing or applying schema changes. Prefer additive migrations and test on a disposable PostgreSQL instance; never run a migration against the expiring production database as an exploratory step.
6. **Web and mobile parity:** use the same API contract and validation rules. A project created on web must load on mobile and vice versa.
7. **Tests:** cover owner isolation, unauthenticated access, multiple projects per user, save/reload, task completion, invalid input, deletion behavior and backup/restore.
8. **Release:** deliver behind a controlled preview/staging path. Do not enable live AI, paid services or production schema changes without their separate readiness gates and owner approval.

### First-slice acceptance test

A new user can sign in, create two separate idea projects, save a confirmed brief and a seven-step task list in each, sign out, sign in on another supported client, and see the correct projects and task completion states. A different account cannot read or modify either project. The user can export the project and invoke the existing account deletion process without leaving orphaned private project data.

This implementation baseline was derived from the checked source files `app/index.html`, `mobile/BusinessStudio.tsx`, `payment-integrity-api/src/server.js` and `docs/ALL_ACCESS_FEATURE_MATRIX.md`. It should be rechecked before implementation because the default branch may change.
