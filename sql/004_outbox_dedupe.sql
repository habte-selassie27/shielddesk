-- Idempotent writes and privacy-safe aggregate view.
CREATE UNIQUE INDEX IF NOT EXISTS runs_unique_per_user ON runs (user_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS audit_unique_per_user ON audit_events (user_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS approvals_unique_per_user ON approvals (user_id, id);

CREATE OR REPLACE VIEW run_latency_by_source AS
SELECT user_id, observed_source,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY latency_ms) AS median_ms,
       percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms) AS p95_ms,
       COUNT(*) AS n
FROM runs WHERE latency_ms IS NOT NULL GROUP BY user_id, observed_source;
