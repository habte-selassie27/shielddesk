-- Slice 2 (additive): extended persistence. METADATA ONLY. No raw-text column,
-- no extracted sensitive values, no placeholder maps, no tokens, no titles
-- (title_hash only). Originals remain in the user's browser IndexedDB.
-- PostgreSQL authoritative for approved metadata; Firestore not authoritative.
-- Requires sql/001 + sql/003 applied first. Idempotent.

-- users: Firebase uid linkage (no email column added; keep minimal)
ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_uid TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_firebase_uid_unique ON users (firebase_uid) WHERE firebase_uid IS NOT NULL;

-- documents_meta: non-sensitive metadata additions (no raw content)
ALTER TABLE documents_meta ADD COLUMN IF NOT EXISTS file_type TEXT;
ALTER TABLE documents_meta ADD COLUMN IF NOT EXISTS file_size BIGINT;
ALTER TABLE documents_meta ADD COLUMN IF NOT EXISTS document_hash TEXT;
ALTER TABLE documents_meta ADD COLUMN IF NOT EXISTS processing_status TEXT;
ALTER TABLE documents_meta ADD COLUMN IF NOT EXISTS entity_count INT;
ALTER TABLE documents_meta ADD COLUMN IF NOT EXISTS redaction_count INT;
ALTER TABLE documents_meta ADD COLUMN IF NOT EXISTS storage_mode TEXT;

CREATE TABLE IF NOT EXISTS privacy_policies (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  policy_name         TEXT NOT NULL,
  policy_configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
  policy_version      INT NOT NULL DEFAULT 1,
  enabled             BOOLEAN NOT NULL DEFAULT true,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT privacy_policies_user_name_version UNIQUE (user_id, policy_name, policy_version),
  CONSTRAINT privacy_policies_version_positive CHECK (policy_version >= 1)
);
CREATE INDEX IF NOT EXISTS idx_privacy_policies_user ON privacy_policies (user_id);

CREATE TABLE IF NOT EXISTS redaction_sessions (
  id                      TEXT PRIMARY KEY,
  user_id                 TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_id             TEXT,
  entity_count            INT NOT NULL DEFAULT 0 CHECK (entity_count >= 0),
  redaction_count         INT NOT NULL DEFAULT 0 CHECK (redaction_count >= 0),
  redaction_policy_version INT NOT NULL DEFAULT 1 CHECK (redaction_policy_version >= 1),
  completed_at            TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_redaction_sessions_user ON redaction_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_redaction_sessions_doc ON redaction_sessions (document_id);

CREATE TABLE IF NOT EXISTS benchmark_runs (
  id                 TEXT PRIMARY KEY,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  benchmark_type     TEXT NOT NULL,
  inference_mode     TEXT NOT NULL,
  model_name         TEXT NOT NULL,
  duration_ms        INT CHECK (duration_ms IS NULL OR duration_ms >= 0),
  measured_accuracy  INT CHECK (measured_accuracy IS NULL OR (measured_accuracy >= 0 AND measured_accuracy <= 10000)), -- basis points; NULL if not measured
  dataset_identifier TEXT,
  is_synthetic       BOOLEAN NOT NULL DEFAULT true,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_benchmark_runs_user ON benchmark_runs (user_id);

CREATE TABLE IF NOT EXISTS storage_backups (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  backup_version      INT NOT NULL,
  encryption_algorithm TEXT NOT NULL DEFAULT 'AES-256-GCM',
  backup_size         BIGINT NOT NULL DEFAULT 0 CHECK (backup_size >= 0),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_storage_backups_user ON storage_backups (user_id);

CREATE TABLE IF NOT EXISTS sync_events (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entity_type     TEXT NOT NULL,
  entity_id       TEXT NOT NULL,
  destination     TEXT NOT NULL CHECK (destination IN ('postgres','firestore')),
  event_type      TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  sync_status     TEXT NOT NULL DEFAULT 'pending'
                    CHECK (sync_status IN ('pending','inflight','synced','failed','dead_letter')),
  retry_count     INT NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  last_error_code TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT sync_events_idempotency UNIQUE (user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_sync_events_user_status ON sync_events (user_id, sync_status);
CREATE INDEX IF NOT EXISTS idx_sync_events_entity ON sync_events (entity_type, entity_id);

CREATE TABLE IF NOT EXISTS user_preferences (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  preference_key   TEXT NOT NULL,
  preference_value JSONB,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_preferences_user_key UNIQUE (user_id, preference_key)
);
CREATE INDEX IF NOT EXISTS idx_user_preferences_user ON user_preferences (user_id);
