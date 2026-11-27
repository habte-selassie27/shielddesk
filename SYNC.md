# Synchronization

Cloud synchronization is **off by default**. No metadata leaves the device until the user enables it.

## Transactional outbox

`frontend/src/lib/sync/` implements a transactional outbox:

- `OutboxEvent` is written in the same IndexedDB transaction as the local audit/run record.
- Each outbox record targets one destination (`firestore` or `postgres`).
- Idempotency key: `${entityType}:${entityId}`; outbox id: `${entityId}:${destination}`.
- Delivery order is by `createdAt`, then id.
- Retry uses exponential backoff with jitter, capped at 30 seconds.
- Records are dead-lettered after 5 attempts or on permanent validation/permission errors.
- Offline state stops a drain and leaves records pending.

## Allowlist validation

`syncValidator.ts` validates exact field sets for `run` and `audit_event`. Forbidden keys include `text`, `document`, `title`, `original`, `map`, `placeholder`, `payload`, `prompt`, `response`, `nonce`, `token`, `secret`, `password`, `apiKey` and `raw`. Metadata strings are capped by `assertMetaSafe`.

## Delivery

- Firestore: `users/{uid}/runs/{id}` and `users/{uid}/audit/{id}`, owner-scoped, create-or-identical-update.
- PostgreSQL: existing backend endpoints `/api/v1/runs` and `/api/v1/audit`, with Firebase ID token and App Check token.

## Firestore rules

`firestore.rules` restricts run and audit documents to their owner, validates field sets and values, and forbids mutation except byte-identical retries.
