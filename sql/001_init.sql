-- Metadata only. No column can hold raw document text, titles, or placeholder maps.
CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documents_meta (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_hash    TEXT NOT NULL,
  revision      INT NOT NULL,
  chars_original INT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS runs (
  id              TEXT PRIMARY KEY,
  user_id         TEXT REFERENCES users(id) ON DELETE CASCADE,
  document_id     TEXT,
  task            TEXT NOT NULL CHECK (task IN ('local_scan_assist','local_summary','cloud_analysis','playground')),
  requested_mode  TEXT NOT NULL CHECK (requested_mode IN ('only_on_device','prefer_on_device','prefer_in_cloud','only_in_cloud')),
  observed_source TEXT NOT NULL CHECK (observed_source IN ('ON_DEVICE','IN_CLOUD','UNKNOWN')),
  model           TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('succeeded','failed','blocked','untrusted')),
  latency_ms      INT,
  payload_hash    TEXT,
  input_chars     INT NOT NULL,
  output_chars    INT,
  error_code      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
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
