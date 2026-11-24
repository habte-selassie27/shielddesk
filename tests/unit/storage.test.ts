import { describe, it, expect, beforeEach } from "vitest";
import {
  DocumentStore,
  AuditEventStore,
  ApprovalStore,
  clearAllLocalData,
  findSentinel,
  getDb,
} from "@/src/storage/indexeddb";
import { EventAuditStore } from "@/src/features/audit";

const SENTINEL = "SENTINEL_ALICE_992@example.invalid";

describe("local storage (INV-02, INV-33)", () => {
  beforeEach(async () => {
    const db = await getDb();
    await Promise.all([
      db.clear("documents"),
      db.clear("runs"),
      db.clear("audit"),
      db.clear("approvals"),
      db.clear("settings"),
    ]);
  });

  it("stores and returns raw document text locally", async () => {
    await DocumentStore.put({
      id: "doc-1",
      title: "Test",
      text: SENTINEL,
      revision: 1,
      createdAt: 1,
      updatedAt: 1,
      findings: [],
    });
    expect((await DocumentStore.get("doc-1"))?.text).toBe(SENTINEL);
  });

  it("rejects audit metadata containing a long free-text string", async () => {
    await expect(
      AuditEventStore.append({
        id: "audit-1",
        type: "inference",
        severity: "info",
        message: "ok",
        at: 1,
        meta: { note: "x".repeat(100) },
      }),
    ).rejects.toThrow(/raw text leak/);
  });

  it("clearAll leaves zero raw text and logs one wipe event", async () => {
    await DocumentStore.put({
      id: "doc-2",
      title: "Test",
      text: SENTINEL,
      revision: 1,
      createdAt: 1,
      updatedAt: 1,
      findings: [],
    });
    await ApprovalStore.put({
      id: "appr-1",
      nonce: "n",
      payloadHash: "hash",
      revision: 1,
      approvedAt: 1,
      expiresAt: 2,
    });
    expect(await findSentinel(SENTINEL)).toBe(true);

    await clearAllLocalData();
    expect(await findSentinel(SENTINEL)).toBe(false);
    const events = await AuditEventStore.list();
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("data-cleared");
  });

  it("audit append supplies ids and timestamps", async () => {
    const event = await EventAuditStore.append({ type: "scan", severity: "success", message: "done", meta: { findings: 1 } });
    expect(event.id).toMatch(/^audit_/);
    expect(event.at).toBeGreaterThan(0);
  });
});
