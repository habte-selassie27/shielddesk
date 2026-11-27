// src/storage/indexeddb.ts
//
// Local-first persistence on Dexie (IndexedDB). Raw document text lives ONLY in
// the `documents` store (and, opt-in + encrypted, `encryptedDocuments`). All
// other stores hold metadata only. Raw text NEVER goes to PostgreSQL/Firestore.
//
// Honest scope: IndexedDB is not guaranteed permanent or immune to browser
// eviction. We request persistent storage where supported and expose health +
// quota checks; callers must handle rejection. Encryption-at-rest is separate
// (encryption.ts) and does not defeat XSS or a compromised device.

import Dexie, { type Table } from "dexie";
import type {
  Approval,
  AuditEvent,
  Document,
  Finding,
  InferenceModeId,
  InferenceSource,
  Run,
} from "@/src/domain/types";
import { assertMetaSafe } from "@/src/domain/audit";
import type { EncryptedPayload } from "@/src/storage/encryption";

const DB_NAME = "shielddesk";
// v1/v2 were created by the previous idb implementation; v3 is additive.
const DB_VERSION = 3;

export interface StoredDocument extends Document {
  findings: Finding[];
  result?: string;
}

// ---- added-in-v3 record types (metadata / ciphertext only) ----

/** Pending synchronization event. Payload is allowlisted metadata, never raw. */
export interface OutboxEvent {
  id: string; // stable id + idempotency key
  createdAt: number;
  updatedAt: number;
  entityType: string;
  entityId: string;
  destination: "postgres" | "firestore";
  eventType: string;
  idempotencyKey: string;
  status: "pending" | "inflight" | "synced" | "failed" | "dead_letter";
  retryCount: number;
  nextAttemptAt?: number;
  lastErrorCode?: string;
  /** allowlisted, sanitized payload only (never raw text / PII / tokens) */
  payload: Record<string, string | number | boolean | null>;
  orderingKey?: string;
}

/** Opt-in encrypted original document. Ciphertext only; key is non-extractable. */
export interface EncryptedDocumentRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  keyId: string;
  payload: EncryptedPayload;
}

/** Non-extractable device key record. Never exported. */
export interface DeviceKeyRecord {
  id: string;
  key: CryptoKey;
  createdAt: number;
}

/** Backup metadata (not the archive itself; archive is downloaded/exported). */
export interface BackupMeta {
  id: string;
  createdAt: number;
  version: number;
  includesOriginals: boolean;
  counts: Record<string, number>;
  sizeBytes: number;
}

export interface SettingRow {
  key: string;
  value: unknown;
}

const TABLE_NAMES = [
  "documents",
  "runs",
  "audit",
  "approvals",
  "settings",
  "outbox",
  "encryptedDocuments",
  "keys",
  "backups",
] as const;
export type TableName = (typeof TABLE_NAMES)[number];

const BASE_SCHEMA = {
  documents: "id",
  runs: "id",
  audit: "id, at, type",
  approvals: "id, documentId",
  settings: "key",
} as const;

const V3_SCHEMA = {
  ...BASE_SCHEMA,
  outbox: "id, createdAt, status, destination, orderingKey",
  encryptedDocuments: "id, createdAt",
  keys: "id",
  backups: "id, createdAt",
  experimentSessions: "id, createdAt",
} as const;

/** Backwards-compatible schema shape (previously exported). */
export interface DbSchema {
  documents: StoredDocument;
  runs: Run;
  audit: AuditEvent;
  approvals: Approval;
  settings: SettingRow;
}

export class ShieldDeskDb extends Dexie {
  documents!: Table<StoredDocument, string>;
  runs!: Table<Run, string>;
  audit!: Table<AuditEvent, string>;
  approvals!: Table<Approval, string>;
  settings!: Table<SettingRow, string>;
  outbox!: Table<OutboxEvent, string>;
  encryptedDocuments!: Table<EncryptedDocumentRecord, string>;
  keys!: Table<DeviceKeyRecord, string>;
  backups!: Table<BackupMeta, string>;
  experimentSessions!: Table<ExperimentSession, string>;

  constructor(name: string = DB_NAME) {
    super(name);
    // v2 = prior idb schema (additive baseline); v3 adds tables, preserves data.
    this.version(2).stores({ ...BASE_SCHEMA });
    this.version(DB_VERSION).stores({ ...V3_SCHEMA });
  }

  table_(name: TableName): Table<unknown, string> {
    return (this as unknown as Record<string, Table<unknown, string>>)[name];
  }

  /** Compatibility shim (was idb's db.clear(name)). */
  async clear(name: TableName): Promise<void> {
    await this.table_(name).clear();
  }

  /** Compatibility shim (was idb's db.getAll(name)). */
  async getAll(name: TableName): Promise<unknown[]> {
    return this.table_(name).toArray();
  }
}

let dbPromise: Promise<ShieldDeskDb> | null = null;

export function getDb(): Promise<ShieldDeskDb> {
  const hasIDB =
    typeof globalThis.indexedDB !== "undefined" ||
    (typeof window !== "undefined" && typeof window.indexedDB !== "undefined");
  if (!hasIDB) throw new Error("IndexedDB unavailable in this environment");
  if (!dbPromise) {
    const db = new ShieldDeskDb(DB_NAME);
    dbPromise = db.open().then(() => db);
  }
  return dbPromise;
}

/** Test helper: close + drop the shared instance. */
export async function resetDbForTests(): Promise<void> {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      db.close();
    } catch {
      /* ignore */
    }
  }
  dbPromise = null;
}

// ---- storage hardening ----

/** Request persistent storage so the browser is less likely to evict data. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
    if (navigator.storage.persisted && (await navigator.storage.persisted())) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export interface StorageEstimate {
  usage: number | null;
  quota: number | null;
  usageRatio: number | null;
  persisted: boolean;
}

export async function getStorageEstimate(): Promise<StorageEstimate> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage) {
      return { usage: null, quota: null, usageRatio: null, persisted: false };
    }
    const est = await navigator.storage.estimate?.();
    const usage = est?.usage ?? null;
    const quota = est?.quota ?? null;
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    return {
      usage,
      quota,
      usageRatio: usage != null && quota ? usage / quota : null,
      persisted,
    };
  } catch {
    return { usage: null, quota: null, usageRatio: null, persisted: false };
  }
}

export interface DbHealth {
  ok: boolean;
  version: number | null;
  stores: string[];
  errorCode?: string;
}

export async function dbHealthCheck(): Promise<DbHealth> {
  try {
    const db = await getDb();
    // round-trip a probe value to verify read/write, then clean up
    const probeKey = "__health_probe__";
    await db.settings.put({ key: probeKey, value: Date.now() });
    await db.settings.get(probeKey);
    await db.settings.delete(probeKey);
    return { ok: true, version: db.verno ?? null, stores: [...db.tables.map((t) => t.name)] };
  } catch (e) {
    return { ok: false, version: null, stores: [], errorCode: e instanceof Error ? e.name : "unknown" };
  }
}

/** Retry once on QuotaExceededError after a best-effort cleanup hook. */
async function withQuotaRetry<T>(op: () => Promise<T>, onQuota?: () => Promise<void>): Promise<T> {
  try {
    return await op();
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    if (name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED") {
      if (onQuota) await onQuota().catch(() => undefined);
      return await op();
    }
    throw e;
  }
}

// ---- repositories (public API preserved) ----

export const DocumentStore = {
  async list(): Promise<StoredDocument[]> {
    const db = await getDb();
    return db.documents.toArray();
  },
  async get(id: string): Promise<StoredDocument | undefined> {
    const db = await getDb();
    return db.documents.get(id);
  },
  async put(doc: StoredDocument): Promise<void> {
    const db = await getDb();
    await withQuotaRetry(() => db.documents.put(doc));
  },
  async delete(id: string): Promise<void> {
    const db = await getDb();
    await db.documents.delete(id);
  },
  async clear(): Promise<void> {
    const db = await getDb();
    await db.documents.clear();
  },
  /** Pagination + optional filtering (search stays local). */
  async listPage(opts: {
    offset?: number;
    limit?: number;
    sort?: "updatedAt" | "createdAt" | "title";
    query?: string;
  } = {}): Promise<{ items: StoredDocument[]; total: number }> {
    const db = await getDb();
    const all = await db.documents.toArray();
    const q = opts.query?.trim().toLowerCase();
    let filtered = all;
    if (q) {
      filtered = all.filter(
        (d) => d.title.toLowerCase().includes(q) || d.text.toLowerCase().includes(q),
      );
    }
    const sort = opts.sort ?? "updatedAt";
    filtered = [...filtered].sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title);
      if (sort === "createdAt") return (b.createdAt ?? 0) - (a.createdAt ?? 0);
      return b.updatedAt - a.updatedAt;
    });
    const offset = Math.max(0, opts.offset ?? 0);
    const limit = Math.max(1, opts.limit ?? 50);
    return { items: filtered.slice(offset, offset + limit), total: filtered.length };
  },
};

export const RunStore = {
  async list(): Promise<Run[]> {
    const db = await getDb();
    return db.runs.toArray();
  },
  async append(run: Run): Promise<void> {
    const db = await getDb();
    await db.runs.put(run);
  },
  /** Write a run and its outbox events in one transaction (transactional outbox). */
  async appendWithOutbox(run: Run, outboxEvents: OutboxEvent[]): Promise<void> {
    const db = await getDb();
    await db.transaction("rw", db.runs, db.outbox, async () => {
      await db.runs.put(run);
      for (const event of outboxEvents) await db.outbox.put(event);
    });
  },
  async clear(): Promise<void> {
    const db = await getDb();
    await db.runs.clear();
  },
};

export const AuditEventStore = {
  async list(): Promise<AuditEvent[]> {
    const db = await getDb();
    const events = await db.audit.toArray();
    return events.sort((a, b) => b.at - a.at);
  },
  async append(event: AuditEvent): Promise<void> {
    assertMetaSafe(event.meta); // INV-03 / 9.9
    const db = await getDb();
    await db.audit.put(event);
  },
  /** Write an audit event and its outbox events in one transaction (transactional outbox). */
  async appendWithOutbox(event: AuditEvent, outboxEvents: OutboxEvent[]): Promise<void> {
    assertMetaSafe(event.meta);
    const db = await getDb();
    await db.transaction("rw", db.audit, db.outbox, async () => {
      await db.audit.put(event);
      for (const outboxEvent of outboxEvents) await db.outbox.put(outboxEvent);
    });
  },
  async clear(): Promise<void> {
    const db = await getDb();
    await db.audit.clear();
  },
};

export const ApprovalStore = {
  async list(): Promise<Approval[]> {
    const db = await getDb();
    return db.approvals.toArray();
  },
  async put(approval: Approval): Promise<void> {
    const db = await getDb();
    await db.approvals.put(approval);
  },
  async markUsed(id: string, usedAt: number): Promise<void> {
    const db = await getDb();
    const approval = await db.approvals.get(id);
    if (approval) await db.approvals.put({ ...approval, usedAt });
  },
  async clear(): Promise<void> {
    const db = await getDb();
    await db.approvals.clear();
  },
};

export const SettingsStore = {
  async get<T>(key: string): Promise<T | undefined> {
    const db = await getDb();
    const row = await db.settings.get(key);
    return row?.value as T | undefined;
  },
  async set(key: string, value: unknown): Promise<void> {
    const db = await getDb();
    await db.settings.put({ key, value });
  },
};

// ---- synchronization outbox (local queue; allowlisted payloads only) ----

export const OutboxStore = {
  async get(id: string): Promise<OutboxEvent | undefined> {
    const db = await getDb();
    return db.outbox.get(id);
  },
  async enqueue(event: OutboxEvent): Promise<void> {
    const db = await getDb();
    await db.outbox.put(event); // stable id => duplicate prevention
  },
  async pending(limit = 100): Promise<OutboxEvent[]> {
    const db = await getDb();
    const rows = await db.outbox.where("status").anyOf(["pending", "failed"]).toArray();
    return rows.sort((a, b) => a.createdAt - b.createdAt).slice(0, limit);
  },
  async list(): Promise<OutboxEvent[]> {
    const db = await getDb();
    return db.outbox.toArray();
  },
  async markInflight(id: string): Promise<void> {
    await patchOutbox(id, { status: "inflight", updatedAt: Date.now() });
  },
  async markSynced(id: string): Promise<void> {
    await patchOutbox(id, { status: "synced", updatedAt: Date.now() });
  },
  async markFailed(id: string, errorCode: string, retryCount: number): Promise<void> {
    await patchOutbox(id, { status: "failed", lastErrorCode: errorCode, retryCount, updatedAt: Date.now() });
  },
  async markDeadLetter(id: string, errorCode: string): Promise<void> {
    await patchOutbox(id, { status: "dead_letter", lastErrorCode: errorCode, updatedAt: Date.now() });
  },
  async counts(): Promise<Record<string, number>> {
    const db = await getDb();
    const all = await db.outbox.toArray();
    const out: Record<string, number> = { pending: 0, inflight: 0, synced: 0, failed: 0, dead_letter: 0 };
    for (const e of all) out[e.status] = (out[e.status] ?? 0) + 1;
    return out;
  },
};

async function patchOutbox(id: string, patch: Partial<OutboxEvent>): Promise<void> {
  const db = await getDb();
  const cur = await db.outbox.get(id);
  if (cur) await db.outbox.put({ ...cur, ...patch });
}

// ---- opt-in encrypted originals + device key ----

export const EncryptedDocumentStore = {
  async put(record: EncryptedDocumentRecord): Promise<void> {
    const db = await getDb();
    await db.encryptedDocuments.put(record);
  },
  async get(id: string): Promise<EncryptedDocumentRecord | undefined> {
    const db = await getDb();
    return db.encryptedDocuments.get(id);
  },
  async list(): Promise<EncryptedDocumentRecord[]> {
    const db = await getDb();
    return db.encryptedDocuments.toArray();
  },
  async delete(id: string): Promise<void> {
    const db = await getDb();
    await db.encryptedDocuments.delete(id);
  },
  async clear(): Promise<void> {
    const db = await getDb();
    await db.encryptedDocuments.clear();
  },
};

export const DeviceKeyStore = {
  async get(id: string): Promise<DeviceKeyRecord | undefined> {
    const db = await getDb();
    return db.keys.get(id);
  },
  async put(record: DeviceKeyRecord): Promise<void> {
    const db = await getDb();
    await db.keys.put(record);
  },
  async clear(): Promise<void> {
    const db = await getDb();
    await db.keys.clear();
  },
};

export const BackupStore = {
  async add(meta: BackupMeta): Promise<void> {
    const db = await getDb();
    await db.backups.put(meta);
  },
  async list(): Promise<BackupMeta[]> {
    const db = await getDb();
    return db.backups.toArray();
  },
};

/** Wipe every store, then write one final data-cleared audit event. */
export async function clearAllLocalData(): Promise<void> {
  const db = await getDb();
  await Dexie.waitFor(
    db.transaction("rw", db.tables, async () => {
      for (const t of db.tables) await t.clear();
    }),
  );
  await db.audit.put({
    id: `audit_${Date.now()}_clear`,
    type: "data-cleared",
    severity: "warning",
    message: "All local data was cleared by the user.",
    at: Date.now(),
    meta: { storesCleared: TABLE_NAMES.length },
  });
}

/** Test helper: detect a sentinel string anywhere it should never be stored. */
export async function findSentinel(sentinel: string): Promise<boolean> {
  const db = await getDb();
  for (const name of TABLE_NAMES) {
    const rows = await db.table_(name).toArray();
    if (JSON.stringify(rows).includes(sentinel)) return true;
  }
  return false;
}


// ---- device key lifecycle ----

/** Get or create a non-extractable per-device AES-256-GCM key. Never exported. */
export async function getOrCreateDeviceKey(db: ShieldDeskDb, keyId: string = "device-key-v1"): Promise<CryptoKey> {
  const existing = await db.keys.get(keyId);
  if (existing?.key) return existing.key;
  const { generateDeviceKey, DEVICE_KEY_ID } = await import("@/src/storage/encryption");
  const key = await generateDeviceKey();
  await db.keys.put({ id: keyId || DEVICE_KEY_ID, key, createdAt: Date.now() });
  return key;
}

// ---- experiment sessions (shared between Playground and Inspector) ----

export interface ExperimentRun {
  mode: InferenceModeId;
  observedSource: InferenceSource;
  latencyMs: number;
  text: string;
  requestId?: string;
  fallback: boolean;
  error?: string;
  status: "succeeded" | "failed" | "untrusted" | "blocked" | "unavailable";
}

export interface ExperimentSession {
  id: string;
  createdAt: number;
  prompt: string;
  promptLabel: string;
  privacyFindings: number;
  redactionCount: number;
  privacyDecision: string;
  runs: ExperimentRun[];
  completedAt?: number;
}

export const ExperimentSessionStore = {
  async list(): Promise<ExperimentSession[]> {
    const db = await getDb();
    const rows = await db.experimentSessions.toArray();
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  },
  async put(session: ExperimentSession): Promise<void> {
    const db = await getDb();
    await db.experimentSessions.put(session);
  },
  async get(id: string): Promise<ExperimentSession | undefined> {
    const db = await getDb();
    return db.experimentSessions.get(id);
  },
  async clear(): Promise<void> {
    const db = await getDb();
    await db.experimentSessions.clear();
  },
};
