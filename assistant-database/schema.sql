-- ALPINOSS Private AI Assistant database
-- PostgreSQL 18. Dedicated database; never share credentials with platform DB.
-- Sensitive message and memory bodies are application-encrypted before storage.
BEGIN;

CREATE TABLE IF NOT EXISTS assistant_owners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_subject TEXT NOT NULL UNIQUE,
  display_label TEXT NOT NULL DEFAULT 'Owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assistant_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES assistant_owners(id) ON DELETE RESTRICT,
  project_key TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, project_key)
);
CREATE INDEX IF NOT EXISTS assistant_projects_owner_updated_idx
  ON assistant_projects(owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS assistant_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES assistant_owners(id) ON DELETE RESTRICT,
  project_id UUID REFERENCES assistant_projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT 'Nowa rozmowa',
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS assistant_conversations_owner_updated_idx
  ON assistant_conversations(owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS assistant_conversations_project_updated_idx
  ON assistant_conversations(project_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS assistant_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES assistant_conversations(id) ON DELETE RESTRICT,
  sequence_no BIGINT NOT NULL CHECK (sequence_no > 0),
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system','tool')),
  body_ciphertext BYTEA NOT NULL,
  encryption_nonce BYTEA NOT NULL,
  encryption_key_version SMALLINT NOT NULL CHECK (encryption_key_version > 0),
  content_sha256 CHAR(64) NOT NULL,
  token_count INTEGER CHECK (token_count IS NULL OR token_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (conversation_id, sequence_no)
);
CREATE INDEX IF NOT EXISTS assistant_messages_conversation_idx
  ON assistant_messages(conversation_id, sequence_no);

CREATE TABLE IF NOT EXISTS assistant_memory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES assistant_owners(id) ON DELETE RESTRICT,
  project_id UUID REFERENCES assistant_projects(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN
    ('preference','project_fact','decision','task','reference')),
  label TEXT NOT NULL,
  value_ciphertext BYTEA NOT NULL,
  encryption_nonce BYTEA NOT NULL,
  encryption_key_version SMALLINT NOT NULL CHECK (encryption_key_version > 0),
  source_message_id UUID REFERENCES assistant_messages(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS assistant_memory_owner_active_idx
  ON assistant_memory_items(owner_id, is_active, updated_at DESC);
CREATE INDEX IF NOT EXISTS assistant_memory_project_idx
  ON assistant_memory_items(project_id, is_active);

CREATE TABLE IF NOT EXISTS assistant_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES assistant_owners(id) ON DELETE RESTRICT,
  project_id UUID REFERENCES assistant_projects(id) ON DELETE SET NULL,
  artifact_type TEXT NOT NULL
    CHECK (artifact_type IN ('document','source_code','image','archive','export','other')),
  file_name TEXT NOT NULL,
  storage_locator TEXT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  byte_size BIGINT NOT NULL CHECK (byte_size >= 0),
  encryption_key_version SMALLINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, storage_locator)
);
CREATE INDEX IF NOT EXISTS assistant_artifacts_project_created_idx
  ON assistant_artifacts(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS assistant_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES assistant_owners(id) ON DELETE RESTRICT,
  project_id UUID REFERENCES assistant_projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  details_ciphertext BYTEA,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','in_progress','blocked','completed','cancelled')),
  due_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS assistant_tasks_owner_status_idx
  ON assistant_tasks(owner_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS assistant_audit_events (
  id BIGSERIAL PRIMARY KEY,
  owner_id UUID REFERENCES assistant_owners(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  object_type TEXT NOT NULL,
  object_id UUID,
  outcome TEXT NOT NULL CHECK (outcome IN ('success','denied','failure')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS assistant_audit_events_created_idx
  ON assistant_audit_events(created_at DESC);
CREATE INDEX IF NOT EXISTS assistant_audit_events_owner_created_idx
  ON assistant_audit_events(owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS assistant_backup_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_scope TEXT NOT NULL CHECK (backup_scope IN
    ('full_database','artifacts','configuration')),
  storage_location TEXT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  byte_size BIGINT NOT NULL CHECK (byte_size >= 0),
  encryption_key_version SMALLINT NOT NULL CHECK (encryption_key_version > 0),
  restore_tested_at TIMESTAMPTZ,
  restore_test_result TEXT CHECK (restore_test_result IN ('passed','failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS assistant_backup_ledger_created_idx
  ON assistant_backup_ledger(created_at DESC);

COMMIT;
