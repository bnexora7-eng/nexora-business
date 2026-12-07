CREATE TABLE IF NOT EXISTS screened_events (
  id BIGSERIAL PRIMARY KEY,
  provider_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  amount NUMERIC(20,4) NOT NULL,
  currency CHAR(3) NOT NULL,
  event_status TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('ACCEPT','REVIEW','REJECT')),
  reason TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider_id, event_id)
);
CREATE TABLE IF NOT EXISTS screening_audit (
  id BIGSERIAL PRIMARY KEY,
  provider_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('ACCEPT','REVIEW','REJECT')),
  reason TEXT NOT NULL,
  is_duplicate BOOLEAN NOT NULL DEFAULT FALSE,
  request_payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS screening_audit_created_at_idx ON screening_audit (created_at DESC);
CREATE INDEX IF NOT EXISTS screening_audit_provider_event_idx ON screening_audit (provider_id, event_id);

CREATE TABLE IF NOT EXISTS app_users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name VARCHAR(40),
  bio VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS display_name VARCHAR(40);
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS bio VARCHAR(160);
CREATE TABLE IF NOT EXISTS app_sessions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS app_sessions_user_id_idx ON app_sessions (user_id);
CREATE INDEX IF NOT EXISTS app_sessions_expiry_idx ON app_sessions (expires_at);

CREATE TABLE IF NOT EXISTS own_payments (
  order_id UUID PRIMARY KEY,
  user_id BIGINT REFERENCES app_users(id) ON DELETE SET NULL,
  mollie_payment_id TEXT UNIQUE,
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 1 AND amount <= 5000),
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  description VARCHAR(100) NOT NULL,
  status TEXT NOT NULL,
  checkout_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE own_payments ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE own_payments DROP CONSTRAINT IF EXISTS own_payments_user_id_fkey;
ALTER TABLE own_payments
  ADD CONSTRAINT own_payments_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS own_payments_user_created_idx ON own_payments (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS project_quotes (
  id UUID PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 1 AND amount <= 5000),
  currency CHAR(3) NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
  description VARCHAR(100) NOT NULL CHECK (length(trim(description)) >= 3),
  company_size_tier TEXT NOT NULL CHECK (company_size_tier IN ('small_company','large_company')),
  status TEXT NOT NULL CHECK (status IN ('draft','approved','payment_pending','paid','cancelled','expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE own_payments ADD COLUMN IF NOT EXISTS quote_id UUID;
ALTER TABLE own_payments DROP CONSTRAINT IF EXISTS own_payments_quote_id_fkey;
ALTER TABLE own_payments
  ADD CONSTRAINT own_payments_quote_id_fkey
  FOREIGN KEY (quote_id) REFERENCES project_quotes(id) ON DELETE SET NULL;
DROP INDEX IF EXISTS own_payments_quote_id_unique_idx;
CREATE INDEX IF NOT EXISTS own_payments_quote_id_idx
  ON own_payments (quote_id) WHERE quote_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS own_payments_quote_id_unique_idx
  ON own_payments (quote_id) WHERE quote_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS project_quotes_user_status_idx
  ON project_quotes (user_id,status,created_at DESC);


CREATE TABLE IF NOT EXISTS community_posts (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  body VARCHAR(1000) NOT NULL CHECK (length(trim(body)) >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS community_posts_created_idx ON community_posts (created_at DESC);

CREATE TABLE IF NOT EXISTS marketplace_listings (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  title VARCHAR(100) NOT NULL,
  description VARCHAR(1000) NOT NULL,
  category VARCHAR(40) NOT NULL,
  price NUMERIC(12,2) NOT NULL CHECK (price >= 0 AND price <= 1000000),
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS marketplace_listings_created_idx ON marketplace_listings (status, created_at DESC);

CREATE TABLE IF NOT EXISTS business_workspaces (
  user_id BIGINT PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  business_name VARCHAR(100) NOT NULL DEFAULT '',
  tagline VARCHAR(180) NOT NULL DEFAULT '',
  goals TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE app_users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS pending_email TEXT;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS mollie_customer_id TEXT UNIQUE;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS mollie_subscription_id TEXT UNIQUE;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'inactive';
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS subscription_started_at TIMESTAMPTZ;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS subscription_updated_at TIMESTAMPTZ;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS subscription_access_until TIMESTAMPTZ;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS subscription_last_payment_created_at TIMESTAMPTZ;
ALTER TABLE app_users DROP CONSTRAINT IF EXISTS app_users_subscription_status_check;
ALTER TABLE app_users ADD CONSTRAINT app_users_subscription_status_check
  CHECK (subscription_status IN ('inactive','activation_pending','active','past_due','canceled'));

CREATE TABLE IF NOT EXISTS email_action_tokens (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_email','reset_password')),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS email_action_tokens_user_purpose_idx
  ON email_action_tokens (user_id, purpose, created_at DESC);
ALTER TABLE email_action_tokens DROP CONSTRAINT IF EXISTS email_action_tokens_purpose_check;
ALTER TABLE email_action_tokens ADD CONSTRAINT email_action_tokens_purpose_check
  CHECK (purpose IN ('verify_email','reset_password','change_email'));

-- Privacy-preserving signup throttle: retain only a keyed-independent hash of the network address.
CREATE TABLE IF NOT EXISTS auth_registration_limits (
  ip_hash CHAR(64) PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempt_count INTEGER NOT NULL CHECK (attempt_count BETWEEN 1 AND 21)
);
CREATE INDEX IF NOT EXISTS auth_registration_limits_window_idx ON auth_registration_limits(window_started_at);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  ip_hash CHAR(64) PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempt_count INTEGER NOT NULL CHECK (attempt_count >= 1 AND attempt_count <= 11)
);

CREATE TABLE IF NOT EXISTS ai_usage_windows (
  user_id BIGINT PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  request_count INTEGER NOT NULL CHECK (request_count >= 1 AND request_count <= 4)
);
CREATE TABLE IF NOT EXISTS ai_monthly_usage (
  period_start DATE PRIMARY KEY,
  reserved_tokens BIGINT NOT NULL CHECK (reserved_tokens >= 0),
  request_count BIGINT NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS backup_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  status TEXT NOT NULL CHECK (status IN ('running','succeeded','failed')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  failure_reason TEXT
);
CREATE INDEX IF NOT EXISTS backup_jobs_started_at_idx ON backup_jobs (started_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS backup_jobs_single_running_idx ON backup_jobs ((status)) WHERE status = 'running';


-- ALPINOSS multi-project workspace. Composite ownership foreign keys ensure
-- child records cannot be attached to a project owned by another account.
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  tagline VARCHAR(180) NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'idea'
    CHECK (stage IN ('idea','understanding','validation','planning','creation','action','learning','completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, user_id)
);
CREATE INDEX IF NOT EXISTS projects_user_updated_idx ON projects (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS project_assumptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL,
  user_id BIGINT NOT NULL,
  assumption VARCHAR(1000) NOT NULL CHECK (length(trim(assumption)) BETWEEN 1 AND 1000),
  status TEXT NOT NULL DEFAULT 'untested' CHECK (status IN ('untested','supported','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (project_id,user_id) REFERENCES projects(id,user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS project_assumptions_owner_idx ON project_assumptions (user_id,project_id,created_at);

CREATE TABLE IF NOT EXISTS project_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL,
  user_id BIGINT NOT NULL,
  title VARCHAR(180) NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 180),
  source_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  confidence TEXT NOT NULL DEFAULT 'medium' CHECK (confidence IN ('low','medium','high')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (project_id,user_id) REFERENCES projects(id,user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS project_evidence_owner_idx ON project_evidence (user_id,project_id,created_at);

CREATE TABLE IF NOT EXISTS project_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL,
  user_id BIGINT NOT NULL,
  title VARCHAR(180) NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 180),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','done','blocked')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  due_date DATE,
  position INTEGER NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (project_id,user_id) REFERENCES projects(id,user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS project_tasks_owner_idx ON project_tasks (user_id,project_id,status,position,created_at);

-- Preserve the existing single-workspace data exactly once. A migration
-- marker prevents a deliberately deleted project from being recreated on
-- every API restart.
CREATE TABLE IF NOT EXISTS alpinoss_schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
WITH first_application AS (
  INSERT INTO alpinoss_schema_migrations(version)
  VALUES ('multi-project-workspace-v1')
  ON CONFLICT (version) DO NOTHING
  RETURNING version
)
INSERT INTO projects (user_id,name,tagline,description)
SELECT w.user_id,
       COALESCE(NULLIF(trim(w.business_name),''),'My first project'),
       w.tagline,
       w.goals
FROM business_workspaces w
CROSS JOIN first_application
WHERE (trim(w.business_name)<>'' OR trim(w.tagline)<>'' OR trim(w.goals)<>'');


-- ALPINOSS validation engine: experiments, source-linked evidence, interviews and decisions.
CREATE UNIQUE INDEX IF NOT EXISTS project_assumptions_identity_idx
  ON project_assumptions(id,project_id,user_id);

CREATE TABLE IF NOT EXISTS project_experiments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL,
  user_id BIGINT NOT NULL,
  assumption_id UUID,
  title VARCHAR(180) NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 180),
  hypothesis VARCHAR(1200) NOT NULL CHECK (length(trim(hypothesis)) BETWEEN 1 AND 1200),
  method TEXT NOT NULL CHECK (length(trim(method)) BETWEEN 1 AND 3000),
  success_criteria TEXT NOT NULL CHECK (length(trim(success_criteria)) BETWEEN 1 AND 2000),
  target_sample INTEGER NOT NULL DEFAULT 0 CHECK (target_sample BETWEEN 0 AND 10000),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','running','completed','cancelled')),
  outcome TEXT CHECK (outcome IN ('supported','rejected','inconclusive')),
  result_summary TEXT NOT NULL DEFAULT '',
  started_at DATE,
  completed_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id,project_id,user_id),
  FOREIGN KEY (project_id,user_id) REFERENCES projects(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY (assumption_id,project_id,user_id) REFERENCES project_assumptions(id,project_id,user_id) ON DELETE SET NULL (assumption_id)
);
CREATE INDEX IF NOT EXISTS project_experiments_owner_idx
  ON project_experiments(user_id,project_id,created_at DESC);

ALTER TABLE project_evidence ADD COLUMN IF NOT EXISTS source_type TEXT NOT NULL DEFAULT 'other';
ALTER TABLE project_evidence ADD COLUMN IF NOT EXISTS source_label VARCHAR(180) NOT NULL DEFAULT '';
ALTER TABLE project_evidence ADD COLUMN IF NOT EXISTS observed_at DATE;
ALTER TABLE project_evidence ADD COLUMN IF NOT EXISTS experiment_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='project_evidence_source_type_check') THEN
    ALTER TABLE project_evidence ADD CONSTRAINT project_evidence_source_type_check
      CHECK (source_type IN ('customer_interview','survey','analytics','market_research','competitor','document','other'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='project_evidence_experiment_owner_fkey') THEN
    ALTER TABLE project_evidence ADD CONSTRAINT project_evidence_experiment_owner_fkey
      FOREIGN KEY (experiment_id,project_id,user_id)
      REFERENCES project_experiments(id,project_id,user_id) ON DELETE SET NULL (experiment_id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS project_interviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL,
  user_id BIGINT NOT NULL,
  experiment_id UUID,
  interview_date DATE NOT NULL,
  participant_segment VARCHAR(180) NOT NULL CHECK (length(trim(participant_segment)) BETWEEN 1 AND 180),
  participant_code VARCHAR(80) NOT NULL DEFAULT '',
  responses JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(responses)='array'),
  key_findings TEXT NOT NULL CHECK (length(trim(key_findings)) BETWEEN 1 AND 5000),
  consent_recorded BOOLEAN NOT NULL DEFAULT FALSE CHECK (consent_recorded=TRUE),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (project_id,user_id) REFERENCES projects(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY (experiment_id,project_id,user_id) REFERENCES project_experiments(id,project_id,user_id) ON DELETE SET NULL (experiment_id)
);
CREATE INDEX IF NOT EXISTS project_interviews_owner_idx
  ON project_interviews(user_id,project_id,interview_date DESC);

CREATE TABLE IF NOT EXISTS project_validation_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL,
  user_id BIGINT NOT NULL,
  experiment_id UUID,
  outcome TEXT NOT NULL CHECK (outcome IN ('continue','revise','stop')),
  rationale TEXT NOT NULL CHECK (length(trim(rationale)) BETWEEN 1 AND 3000),
  evidence_summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (project_id,user_id) REFERENCES projects(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY (experiment_id,project_id,user_id) REFERENCES project_experiments(id,project_id,user_id) ON DELETE SET NULL (experiment_id)
);
CREATE INDEX IF NOT EXISTS project_validation_decisions_owner_idx
  ON project_validation_decisions(user_id,project_id,created_at DESC);

INSERT INTO alpinoss_schema_migrations(version)
VALUES ('project-validation-engine-v1')
ON CONFLICT (version) DO NOTHING;

 
-- Marketplace foundation: seller identity, order lifecycle, escrow state, payouts,
-- disputes and verified post-completion reviews. Escrow is bookkeeping only:
-- no funds are accepted, held, released or refunded by this schema.
CREATE TABLE IF NOT EXISTS marketplace_seller_profiles (
  user_id BIGINT PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  display_name VARCHAR(100) NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 100),
  description VARCHAR(1000) NOT NULL DEFAULT '',
  country VARCHAR(80) NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS marketplace_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id BIGINT NOT NULL REFERENCES marketplace_listings(id) ON DELETE RESTRICT,
  buyer_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  seller_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 100),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'EUR' CHECK (currency='EUR'),
  total_amount NUMERIC(14,2) NOT NULL CHECK (total_amount >= 0),
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested','accepted','fulfilled','completed','cancelled','disputed')),
  buyer_note VARCHAR(1000) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (buyer_id <> seller_id)
);
CREATE INDEX IF NOT EXISTS marketplace_orders_buyer_idx ON marketplace_orders(buyer_id,created_at DESC);
CREATE INDEX IF NOT EXISTS marketplace_orders_seller_idx ON marketplace_orders(seller_id,created_at DESC);
CREATE TABLE IF NOT EXISTS marketplace_escrow_records (
  order_id UUID PRIMARY KEY REFERENCES marketplace_orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'not_funded'
    CHECK (status IN ('not_funded','funding_disabled','released','refunded','disputed')),
  provider_reference TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS marketplace_payout_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL DEFAULT 'EUR' CHECK (currency='EUR'),
  status TEXT NOT NULL DEFAULT 'blocked'
    CHECK (status IN ('blocked','pending','paid','rejected')),
  reason TEXT NOT NULL DEFAULT 'Payouts are disabled until payment compliance is approved',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS marketplace_disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES marketplace_orders(id) ON DELETE RESTRICT,
  opened_by BIGINT NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  reason VARCHAR(1000) NOT NULL CHECK (length(trim(reason)) BETWEEN 10 AND 1000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','under_review','resolved','rejected')),
  resolution_note VARCHAR(1000) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS marketplace_disputes_one_open_idx
  ON marketplace_disputes(order_id) WHERE status IN ('open','under_review');
CREATE TABLE IF NOT EXISTS marketplace_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES marketplace_orders(id) ON DELETE RESTRICT,
  reviewer_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  seller_id BIGINT NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body VARCHAR(1000) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(order_id,reviewer_id)
);
CREATE INDEX IF NOT EXISTS marketplace_reviews_seller_idx ON marketplace_reviews(seller_id,created_at DESC);


-- ALPINOSS one-time project billing and settlement foundations.
-- These records do not move funds and do not constitute issued tax invoices.
CREATE TABLE IF NOT EXISTS project_payment_milestones (
  id UUID PRIMARY KEY,
  quote_id UUID NOT NULL REFERENCES project_quotes(id) ON DELETE RESTRICT,
  sequence_no INTEGER NOT NULL CHECK (sequence_no BETWEEN 1 AND 20),
  milestone_type TEXT NOT NULL CHECK (milestone_type IN ('advance','interim','final_balance')),
  description VARCHAR(200) NOT NULL CHECK (length(trim(description)) >= 3),
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0.01 AND amount <= 5000),
  currency CHAR(3) NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
  due_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned','payment_pending','paid','overdue','cancelled')),
  paid_payment_order_id UUID REFERENCES own_payments(order_id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (quote_id, sequence_no)
);
CREATE INDEX IF NOT EXISTS project_payment_milestones_quote_idx
  ON project_payment_milestones (quote_id, sequence_no);

CREATE TABLE IF NOT EXISTS project_billing_documents (
  id UUID PRIMARY KEY,
  quote_id UUID NOT NULL REFERENCES project_quotes(id) ON DELETE RESTRICT,
  milestone_id UUID REFERENCES project_payment_milestones(id) ON DELETE RESTRICT,
  document_type TEXT NOT NULL CHECK (document_type IN ('advance_request','invoice','final_invoice','credit_note')),
  document_number TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','void')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0.01 AND amount <= 5000),
  currency CHAR(3) NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
  vat_rate NUMERIC(5,2),
  vat_amount NUMERIC(12,2),
  due_at TIMESTAMPTZ,
  issued_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (vat_rate IS NULL OR (vat_rate >= 0 AND vat_rate <= 100)),
  CHECK (vat_amount IS NULL OR (vat_amount >= 0 AND vat_amount <= amount))
);
CREATE INDEX IF NOT EXISTS project_billing_documents_quote_idx
  ON project_billing_documents (quote_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_refund_requests (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES own_payments(order_id) ON DELETE RESTRICT,
  requested_by BIGINT REFERENCES app_users(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0.01 AND amount <= 5000),
  currency CHAR(3) NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
  reason VARCHAR(500) NOT NULL CHECK (length(trim(reason)) >= 3),
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested','approved','submitted','refunded','rejected','failed')),
  provider_refund_id TEXT UNIQUE,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payment_refund_requests_order_idx
  ON payment_refund_requests (order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_settlement_ledger (
  id BIGSERIAL PRIMARY KEY,
  order_id UUID REFERENCES own_payments(order_id) ON DELETE RESTRICT,
  quote_id UUID REFERENCES project_quotes(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('payment_received','refund_issued','fee_recorded','adjustment')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0 AND amount <= 5000),
  currency CHAR(3) NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
  source_reference TEXT NOT NULL UNIQUE,
  description VARCHAR(200) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payment_settlement_ledger_quote_idx
  ON payment_settlement_ledger (quote_id, occurred_at DESC);
