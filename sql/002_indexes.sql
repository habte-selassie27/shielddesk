CREATE INDEX IF NOT EXISTS runs_user_created ON runs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_user_at ON audit_events (user_id, at DESC);
CREATE INDEX IF NOT EXISTS approvals_user_doc ON approvals (user_id, document_id);
CREATE INDEX IF NOT EXISTS documents_meta_user_updated ON documents_meta (user_id, updated_at DESC);
