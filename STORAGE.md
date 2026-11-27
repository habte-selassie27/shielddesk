# Storage

## Local-first (IndexedDB / Dexie)

Raw document text lives only in browser IndexedDB, primarily the `documents` store. Other stores hold metadata, findings, runs, audit events, approvals, settings, sync outbox, encrypted originals, device keys and backup metadata.

- Database: `shielddesk`, Dexie version 3 (additive from the earlier idb v2 schema).
- `clearAllLocalData()` wipes every store transactionally, then writes one final `data-cleared` audit event.
- `findSentinel()` scans every store for a string that should never be stored.
- `dbHealthCheck()`, `getStorageEstimate()` and `requestPersistentStorage()` provide honest storage health.

IndexedDB is **not** guaranteed permanent or immune to browser eviction. Persistent storage is requested on app start and reported as granted/not granted.

## Encryption

`frontend/src/storage/encryption.ts` uses Web Crypto:

- AES-256-GCM with a unique 12-byte IV per encryption
- non-extractable per-device key stored in IndexedDB
- PBKDF2-SHA-256 for passphrase-protected backups
- versioned backup archives with integrity verification

Encrypted-at-rest does not protect against XSS or a compromised device.

## Backups

`frontend/src/storage/backup.ts` exports and imports versioned, encrypted archives. Original documents are excluded by default (`includeOriginals: false`). Settings are allowlisted. Conflict modes: `skip`, `overwrite`, `keep-both`.

## Cloud synchronization

See `SYNC.md`. Cloud sync is **off by default**. When enabled, only allowlisted metadata is queued and delivered.
