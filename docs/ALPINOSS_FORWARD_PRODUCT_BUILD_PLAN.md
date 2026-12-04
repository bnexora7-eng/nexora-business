# ALPINOSS — Forward Product Build Plan

**Created:** 4 December 2026  
**Status:** Active product direction  
**Owner decision:** Build ALPINOSS forward. Historical Nexora/Lektor infrastructure recovery is parallel maintenance and must not block product development.

## Product direction

ALPINOSS is the umbrella platform and brand. Build the platform as a coherent product, not as an endless recovery exercise. Existing code, prototypes, repositories and services are foundations to inspect and improve; they are not the definition or limit of the product.

The four user-facing areas remain:
1. **My Space** — member identity, personal/business workspace, saved work and project progress.
2. **Digital Tools** — practical tools, guided workflows and clearly labelled demonstrations.
3. **Marketplace** — discovery, offers, listings, saved items and future verified transactions.
4. **Community** — member profiles, publishing, discovery and, later, conversations.

Rewards and participation mechanics can connect the four areas after their core user journeys are reliable.

## Operating rules — effective 4 December 2026

- A direct instruction from the owner to **work** means continue the requested task end-to-end using available connected tools; do not stop at a plan or repeatedly ask the owner to perform actions the assistant can perform.
- Product development is the default priority. Do not restart historical recovery investigations unless a specific build task depends on them.
- Do not claim a feature, deployment, test, backup or integration is complete until its result has been checked.
- Keep a durable record of material decisions, implementation changes, test outcomes and release checkpoints in the repository. Commit work to a named branch and preserve a reviewable history.
- Keep credentials, tokens, private keys, personal records and database contents out of source control, chat and logs.
- Do not make destructive production changes, change billing, enable live payments, deploy risky changes or merge to the production branch without explicit approval.
- Keep the user-facing product honest: mark incomplete or simulated functions clearly; do not imply bank connectivity, fraud certification, live checkout, payouts or production AI where those capabilities are not verified.
- Historical services may be inspected when useful, but a missing legacy Render workspace is not a blocker to front-end, mobile, product design, local tests or isolated development.

## Build sequence

### Track A — Product foundation
- Establish one consistent product navigation and identity across web and mobile.
- Define the member journey: discover ALPINOSS → register → complete profile → enter My Space.
- Make account state, loading, empty, error and success states consistent.
- Ensure all four core areas have clear entry points and usable mobile layouts.
- Keep accessibility, responsive behavior and privacy boundaries in acceptance criteria.

### Track B — My Space
- Complete profile editing and persistence.
- Make workspace create/read/update behavior reliable.
- Add saved work and project progress with explicit ownership and account isolation.
- Add export/backup affordances for user-created work where appropriate.

### Track C — Community
- Complete profile display names and safe author attribution.
- Complete post creation, reading, pagination and moderation/reporting design.
- Prevent email addresses and private account data from appearing publicly.
- Treat real-time messaging as a later phase, not a claimed current feature.

### Track D — Marketplace
- Complete listing creation, discovery, search, filters and saved listings.
- Define seller identity, listing status, expiry and reporting/moderation.
- Keep checkout, escrow and payouts disabled until provider, legal and operational gates pass.

### Track E — Digital Tools and Rewards
- Ship useful deterministic tools first, with documented inputs/outputs and tests.
- Keep AI-powered planning disabled until server-side provider configuration, budget controls, privacy review and integration tests pass.
- Define points, eligibility, anti-abuse and redemption rules before introducing monetary or redeemable rewards.

### Track F — Release quality
- Run automated API, web and mobile tests.
- Test registration, login, session restore, logout, deletion and all core user journeys on real devices.
- Verify production readiness, monitoring, data retention and isolated backup restoration.
- Complete independent security/privacy review and legal review before production data or transactions.

## Immediate execution priorities

1. Inspect the active product branches and consolidate the highest-value existing work without blindly merging drafts.
2. Make the core four-area member experience coherent and testable.
3. Close the basic profile, workspace, Community and Marketplace user journeys.
4. Record each implementation and its verification in this repository.
5. Keep legacy database recovery and historical account access as a separate maintenance track.

## Current known baseline

The repository contains a static web workspace and a Node/PostgreSQL API scaffold. The web workspace already calls authenticated endpoints for Business workspace persistence, Community posts and Marketplace listings. The Android app has separate navigation and feature screens. Several improvements exist in open pull requests, including profile display names, saved Marketplace offers, Business Studio progress persistence and workspace deep links. These changes must be reviewed and tested before integration; an open pull request is not a shipped feature.

The Payment Integrity experience is a deterministic demonstration, not certified fraud detection. Live payments and paid AI functionality remain disabled. Production readiness, physical-device acceptance and independent security/privacy review remain release gates.

## Change log

- **2026-12-04:** Owner reaffirmed that the priority is forward development of ALPINOSS, not repeated recovery of previously built Nexora infrastructure. This plan records the operating rules and forward product sequence.


- **2026-12-04:** Added a local-only Project Effort Estimator to Digital Tools. It calculates hours including contingency and indicative labour cost from user-entered assumptions; it does not transmit or persist inputs and clearly excludes VAT and non-labour costs.

- **Verification added:** `payment-integrity-api/test/frontend.test.js` now checks that the estimator UI is present, browser script parses, privacy/VAT disclosures exist, and the calculation returns expected values for standard, zero and contingency cases. API test workflow is triggered by changes to this test path.

- **2026-12-04:** Extended My Space with an account-owned public display name, private email handling, persisted project stage and next action. Added authenticated profile update API, database migrations, Community author attribution using display names only, and API/frontend regression tests.
\n- **2026-12-04:** Added private, persistent My Space project tasks with create, complete/reopen, delete, account-scoped API access and PostgreSQL integration/frontend tests.\n
- **2026-12-04:** Added private, persistent My Space project tasks with create, complete/reopen, delete, account-scoped API access and PostgreSQL integration/frontend tests.

- **2026-12-04:** Added private Marketplace saved offers: authenticated members can save and remove active listings, load a personal shortlist, and the API enforces account ownership with idempotent saves.

- **2026-12-04:** Added seller controls in Marketplace: authenticated members can view all their own offers, edit listing details, pause public visibility and reactivate offers. API updates are ownership-scoped; integration tests cover a second account attempting to modify another member's listing.

- **2026-12-04:** Marketplace now exposes privacy-safe public seller profiles: public display name, membership date and count of active offers. Marketplace cards can open a seller profile. Public profile responses deliberately omit email and other private account fields; verified accounts only are visible.

- **2026-12-04:** Upgraded My Space project tasks with low/normal/high/urgent priority, optional due dates, overdue indicators and deterministic priority/due-date ordering. Existing tasks are migrated in place with a default normal priority; all reads and updates remain account-scoped.


- **2026-12-04:** Added the My Space project dashboard foundation: account-scoped activity history for task creation, completion/reopening, priority and due-date changes, deletion, and project stage/next-action changes; task progress aggregates (completion percentage, open, overdue and high-priority counts); and a recent activity timeline. Added API contract and integration coverage for account isolation and authentication. This remains in the review branch, not production.


- **2026-12-04:** Extended member profiles with editable headline, short bio and optional public website. Added database migration, strict input validation (including HTTP(S)-only website URLs), public profile API fields, a live My Space preview, OpenAPI documentation and integration tests confirming private fields are not exposed. Development branch only.

- **2026-12-04:** Connected Community post author names to privacy-safe public member profiles. Community feed now includes verified authors' member IDs alongside display names; selecting a name loads headline, bio, join date and active Marketplace offer count. Optional website links are restricted to HTTP(S), rendered with safe link attributes, and all profile text uses text nodes. Email and private workspace fields are not exposed. Added frontend and API integration regression coverage. Development branch only.
