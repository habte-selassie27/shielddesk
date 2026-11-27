# Database (PostgreSQL)

PostgreSQL is the authoritative server-side store for **approved metadata only**. It never receives raw document text, extracted values, titles, placeholder maps, tokens, passwords, or unredacted AI responses.

## Schema authority

Canonical migrations live in `sql/*.sql` and are applied in filename order by `npm run migrate`:

- `001_init.sql` — `users`, `documents_meta`, `runs`, `approvals`, `audit_events`
- `002_indexes.sql`
- `003_tierb.sql` — Tier B metadata tables and user scoping
- `004_outbox_dedupe.sql` — idempotent writes and latency view
- `005_persistence.sql` — `privacy_policies`, `redaction_sessions`, `benchmark_runs`, `storage_backups`, `sync_events`, `user_preferences`, plus non-sensitive `documents_meta` additions

`backend/server/schema.sql` is a deprecated duplicate and is not used.

A canonical Drizzle schema is provided in `backend/src/db/schema.ts` and `drizzle.config.ts`; `npm run db:check` validates it. Backend repositories still use the existing `pg` pool; Drizzle is additive.

## Ownership and access control

Every sensitive query is scoped by `user_id`, which is derived from the verified Firebase ID token (`req.uid`), never from request body. Foreign keys cascade on user deletion. `sync_events` enforces `(user_id, idempotency_key)` uniqueness.

## Metadata-only guarantees

- `documents_meta` stores `title_hash`, never titles.
- `runs` stores counts, hashes, modes, observed source, latency and status.
- `audit_events.meta` is JSONB and constrained to under 2 KB; backend validators reject unknown fields and long strings.
- `sync_events.payload` is validated by the frontend allowlist before enqueue and by backend validators at the boundary.

## Commands

```bash
npm run migrate          # apply sql/*.sql in one transaction
npm run db:check         # validate Drizzle schema
```

## Verification

- `tests/unit/backend-schema.test.ts` — no raw/sensitive columns in canonical SQL
- `tests/unit/backend-tierb.test.ts` — validators reject raw fields and oversized metadata
- `tests/unit/persistence-schema.test.ts` — `sql/005` applies on in-memory Postgres and enforces idempotency

Live PostgreSQL was manually verified: all `sql/*.sql` migrations apply cleanly to PostgreSQL 14, and sample inserts into `privacy_policies`, `user_preferences` and `sync_events` succeed with user scoping. The automated suite still uses in-memory Postgres (pg-mem) because it cannot assume credentials.
