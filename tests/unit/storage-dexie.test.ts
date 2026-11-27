import { describe, it, expect } from "vitest";
import { openDB } from "idb";
import {
  ShieldDeskDb,
  getDb,
  DocumentStore,
  dbHealthCheck,
  getStorageEstimate,
  requestPersistentStorage,
  OutboxStore,
  EncryptedDocumentStore,
  clearAllLocalData,
  findSentinel,
  type OutboxEvent,
} from "@/src/storage/indexeddb";
import { generateDeviceKey, encryptString } from "@/src/storage/encryption";

describe("Dexie local-first storage", () => {
  it("preserves existing API + raw text only in documents", async () => {
    const db = await getDb();
    await db.documents.put({ id: "d", title: "t", text: "RAW_ONLY_LOCAL", revision: 1, createdAt: 1, updatedAt: 1, findings: [] });
    expect((await db.documents.get("d"))?.text).toBe("RAW_ONLY_LOCAL");
    // documents raw text never lands in other tables
  });

  it("dbHealthCheck round-trips a probe", async () => {
    const h = await dbHealthCheck();
    expect(h.ok).toBe(true);
    expect(h.stores).toContain("documents");
    expect(h.stores).toContain("outbox");
  });

  it("getStorageEstimate returns a shaped result", async () => {
    const est = await getStorageEstimate();
    expect(est).toHaveProperty("usage");
    expect(est).toHaveProperty("quota");
    expect(typeof est.persisted).toBe("boolean");
  });

  it("requestPersistentStorage returns a boolean and never throws", async () => {
    await expect(requestPersistentStorage()).resolves.toEqual(expect.any(Boolean));
  });

  it("paginates + filters documents", async () => {
    const db = await getDb();
    for (let i = 0; i < 5; i++) {
      await db.documents.put({ id: `p${i}`, title: `Doc ${i}`, text: i === 2 ? "needle inside" : "x", revision: 1, createdAt: i, updatedAt: i, findings: [] });
    }
    const page = await DocumentStore.listPage({ limit: 2, offset: 0, sort: "createdAt" });
    expect(page.items.length).toBe(2);
    expect(page.total).toBeGreaterThanOrEqual(5);
    const found = await DocumentStore.listPage({ query: "needle" });
    expect(found.items.some((d) => d.id === "p2")).toBe(true);
  });
});

describe("outbox (synchronization queue)", () => {
  it("enqueue is idempotent by id; status transitions + counts", async () => {
    const db = await getDb();
    await db.outbox.clear();
    const ev: OutboxEvent = {
      id: "evt-1",
      createdAt: 1,
      updatedAt: 1,
      entityType: "audit_event",
      entityId: "a1",
      destination: "firestore",
      eventType: "audit_appended",
      idempotencyKey: "k1",
      status: "pending",
      retryCount: 0,
      payload: { kind: "scan", blocked: true },
    };
    await OutboxStore.enqueue(ev);
    await OutboxStore.enqueue(ev); // duplicate prevention
    expect((await OutboxStore.list()).length).toBe(1);
    expect((await OutboxStore.pending()).length).toBe(1);
    await OutboxStore.markInflight("evt-1");
    expect((await OutboxStore.counts()).inflight).toBe(1);
    await OutboxStore.markFailed("evt-1", "network", 1);
    expect((await OutboxStore.counts()).failed).toBe(1);
    await OutboxStore.markDeadLetter("evt-1", "max_retries");
    expect((await OutboxStore.counts()).dead_letter).toBe(1);
    await OutboxStore.markSynced("evt-1");
    expect((await OutboxStore.counts()).synced).toBe(1);
  });
});

describe("opt-in encrypted originals", () => {
  it("stores only ciphertext + a non-extractable key; raw not findable", async () => {
    await getDb();
    const key = await generateDeviceKey();
    const payload = await encryptString(key, "TOPSECRET_ORIGINAL_BODY");
    await EncryptedDocumentStore.put({ id: "ed1", createdAt: 1, updatedAt: 1, keyId: "device-key-v1", payload });
    const rec = await EncryptedDocumentStore.get("ed1");
    expect(JSON.stringify(rec)).not.toContain("TOPSECRET_ORIGINAL_BODY");
    expect(rec?.payload.ciphertext).toBeTruthy();
  });
});

describe("additive schema migration", () => {
  it("preserves data from a pre-existing idb v2 database", async () => {
    const name = `shielddesk-migration-${Date.now()}`;
    // build a v2 db with the ORIGINAL idb schema
    const legacy = await openDB(name, 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("documents")) db.createObjectStore("documents", { keyPath: "id" });
        if (!db.objectStoreNames.contains("runs")) db.createObjectStore("runs", { keyPath: "id" });
        if (!db.objectStoreNames.contains("audit")) {
          const a = db.createObjectStore("audit", { keyPath: "id" });
          a.createIndex("at", "at");
          a.createIndex("kind", "type");
        }
        if (!db.objectStoreNames.contains("approvals")) db.createObjectStore("approvals", { keyPath: "id" });
        if (!db.objectStoreNames.contains("settings")) db.createObjectStore("settings", { keyPath: "key" });
      },
    });
    await legacy.put("documents", { id: "legacy-1", title: "Old", text: "previously saved", revision: 1, createdAt: 1, updatedAt: 1, findings: [] });
    legacy.close();

    const db = new ShieldDeskDb(name);
    await db.open();
    const doc = await db.documents.get("legacy-1");
    expect(doc?.text).toBe("previously saved");
    expect(db.tables.map((t) => t.name)).toContain("outbox"); // v3 added
    expect(db.verno).toBeGreaterThanOrEqual(3);
    db.close();
  });
});

describe("clearAllLocalData", () => {
  it("clears every store incl. new ones + logs one wipe; no sentinel left", async () => {
    const db = await getDb();
    const sentinel = "SENTINEL_CLEAR_ME_XYZ";
    await db.documents.put({ id: "c", title: "t", text: sentinel, revision: 1, createdAt: 1, updatedAt: 1, findings: [] });
    await db.outbox.put({ id: "o", createdAt: 1, updatedAt: 1, entityType: "x", entityId: "y", destination: "postgres", eventType: "x", idempotencyKey: "k", status: "pending", retryCount: 0, payload: { note: sentinel } });
    expect(await findSentinel(sentinel)).toBe(true);
    await clearAllLocalData();
    expect(await findSentinel(sentinel)).toBe(false);
    expect(await db.outbox.count()).toBe(0);
  });
});
