-- Metadata only. No column can hold raw document text, titles, or placeholder maps.
CREATE TABLE IF NOT EXISTS documents_meta (
  id TEXT PRIMARY KEY,
  title_hash TEXT NOT NULL,
  revision INTEGER NOT NULL,
  chars_original INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  policy TEXT NOT NULL,
  observed_mode TEXT NOT NULL,
  status TEXT NOT NULL,
  duration_ms INTEGER,
  latency_ms INTEGER,
  requested_mode TEXT,
  observed_source TEXT,
  payload_hash TEXT,
  input_chars INTEGER,
  output_chars INTEGER,
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_documents_meta_updated_at ON documents_meta (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_runs_created_at ON runs (created_at DESC);
