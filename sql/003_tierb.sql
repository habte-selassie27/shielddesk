-- Tier B metadata tables. No column can hold raw document text or placeholder maps.
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS approvals (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_id       TEXT NOT NULL,
  document_revision INT NOT NULL,
  payload_hash      TEXT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL,
  expires_at        TIMESTAMPTZ NOT NULL,
  used_at           TIMESTAMPTZ,
  revoked_at        TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_events (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,
  at          TIMESTAMPTZ NOT NULL,
  document_id TEXT,
  run_id      TEXT,
  meta        JSONB NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT meta_small CHECK (pg_column_size(meta) < 2048)
);

ALTER TABLE runs ADD COLUMN IF NOT EXISTS user_id TEXT;

CREATE INDEX IF NOT EXISTS idx_approvals_user_doc ON approvals (user_id, document_id);
CREATE INDEX IF NOT EXISTS idx_runs_user_created ON runs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user_at ON audit_events (user_id, at DESC);
