// src/storage/indexeddb.ts
// Raw document text lives ONLY in the `documents` store (and the in-memory map).
// All other stores hold metadata only.

import { openDB, type IDBPDatabase } from "idb";
import type {
  Approval,
  AuditEvent,
  Document,
  Finding,
  Run,
} from "@/src/domain/types";
import { assertMetaSafe } from "@/src/domain/audit";

const DB_NAME = "shielddesk";
const DB_VERSION = 2;

export interface StoredDocument extends Document {
  findings: Finding[];
  result?: string;
}

export interface DbSchema {
  documents: StoredDocument;
  runs: Run;
  audit: AuditEvent;
  approvals: Approval;
  settings: { key: string; value: unknown };
}

let dbPromise: Promise<IDBPDatabase<DbSchema>> | null = null;

export function getDb(): Promise<IDBPDatabase<DbSchema>> {
  if (typeof window === "undefined") throw new Error("IndexedDB unavailable on server");
  if (!dbPromise) {
    dbPromise = openDB<DbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("documents")) {
          db.createObjectStore("documents", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("runs")) {
          db.createObjectStore("runs", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("audit")) {
          const audit = db.createObjectStore("audit", { keyPath: "id" });
          audit.createIndex("at", "at");
          audit.createIndex("kind", "type");
        }
        if (!db.objectStoreNames.contains("approvals")) {
          const approvals = db.createObjectStore("approvals", { keyPath: "id" });
          approvals.createIndex("documentId", "documentId");
        }
        if (!db.objectStoreNames.contains("settings")) {
          db.createObjectStore("settings", { keyPath: "key" });
        }
      },
    });
  }
  return dbPromise;
}

export const DocumentStore = {
  async list(): Promise<StoredDocument[]> {
    const db = await getDb();
    return db.getAll("documents");
  },
  async get(id: string): Promise<StoredDocument | undefined> {
    const db = await getDb();
    return db.get("documents", id);
  },
  async put(doc: StoredDocument): Promise<void> {
    const db = await getDb();
    await db.put("documents", doc);
  },
  async delete(id: string): Promise<void> {
    const db = await getDb();
    await db.delete("documents", id);
  },
  async clear(): Promise<void> {
    const db = await getDb();
    await db.clear("documents");
  },
};

export const RunStore = {
  async list(): Promise<Run[]> {
    const db = await getDb();
    return db.getAll("runs");
  },
  async append(run: Run): Promise<void> {
    const db = await getDb();
    await db.put("runs", run);
  },
  async clear(): Promise<void> {
    const db = await getDb();
    await db.clear("runs");
  },
};

export const AuditEventStore = {
  async list(): Promise<AuditEvent[]> {
    const db = await getDb();
    const events = await db.getAll("audit");
    return events.sort((a, b) => b.at - a.at);
  },
  async append(event: AuditEvent): Promise<void> {
    assertMetaSafe(event.meta);
    const db = await getDb();
    await db.put("audit", event);
  },
  async clear(): Promise<void> {
    const db = await getDb();
    await db.clear("audit");
  },
};

export const ApprovalStore = {
  async list(): Promise<Approval[]> {
    const db = await getDb();
    return db.getAll("approvals");
  },
  async put(approval: Approval): Promise<void> {
    const db = await getDb();
    await db.put("approvals", approval);
  },
  async markUsed(id: string, usedAt: number): Promise<void> {
    const db = await getDb();
    const approval = await db.get("approvals", id);
    if (approval) await db.put("approvals", { ...approval, usedAt });
  },
  async clear(): Promise<void> {
    const db = await getDb();
    await db.clear("approvals");
  },
};

export const SettingsStore = {
  async get<T>(key: string): Promise<T | undefined> {
    const db = await getDb();
    const row = await db.get("settings", key);
    return row?.value as T | undefined;
  },
  async set(key: string, value: unknown): Promise<void> {
    const db = await getDb();
    await db.put("settings", { key, value });
  },
};

/** Wipe every store, then write one final data-cleared audit event. */
export async function clearAllLocalData(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.clear("documents"),
    db.clear("runs"),
    db.clear("audit"),
    db.clear("approvals"),
    db.clear("settings"),
  ]);
  await AuditEventStore.append({
    id: `audit_${Date.now()}_clear`,
    type: "data-cleared",
    severity: "warning",
    message: "All local data was cleared by the user.",
    at: Date.now(),
    meta: { storesCleared: 5 },
  });
}

/** Test helper: detect a sentinel string anywhere it should never be stored. */
export async function findSentinel(sentinel: string): Promise<boolean> {
  const db = await getDb();
  const stores = ["documents", "runs", "audit", "approvals", "settings"] as const;
  for (const name of stores) {
    const rows = await db.getAll(name);
    if (JSON.stringify(rows).includes(sentinel)) return true;
  }
  return false;
}
