import { describe, it, expect, beforeEach } from "vitest";
import { ShieldDeskDb } from "@/src/storage/indexeddb";
import { exportBackup, importBackup, buildBackupPayload } from "@/src/storage/backup";

let n = 0;

async function freshDb(): Promise<ShieldDeskDb> {
  const db = new ShieldDeskDb(`shielddesk-backup-test-${++n}`);
  await db.open();
  return db;
}

const SENTINEL = "SENTINEL_RAW_ORIGINAL_alice@example.invalid";

async function seed(db: ShieldDeskDb): Promise<void> {
  await db.documents.put({
    id: "doc-1",
    title: "Vendor agreement",
    text: `Body text with ${SENTINEL} inside.`,
    revision: 3,
    createdAt: 1,
    updatedAt: 2,
    findings: [],
  });
  await db.approvals.put({
    id: "appr-1",
    nonce: "SUPER_SECRET_NONCE",
    payloadHash: "deadbeef",
    revision: 3,
    approvedAt: 1,
    expiresAt: 9999,
  });
  await db.settings.put({ key: "theme", value: "dark" });
  await db.settings.put({ key: "secret_api_key", value: "sk-should-not-export" });
}

describe("backup export/import", () => {
  let db: ShieldDeskDb;
  beforeEach(async () => {
    db = await freshDb();
    await seed(db);
  });

  it("metadata-only backup excludes originals", async () => {
    const payload = await buildBackupPayload(db, { password: "pw", includeOriginals: false });
    expect(payload.originals).toBeUndefined();
    expect(payload.documentsMeta).toHaveLength(1);
    expect(payload.documentsMeta[0].title).toBe("Vendor agreement");
    expect(JSON.stringify(payload)).not.toContain(SENTINEL);
  });

  it("never exports approval nonce or payloadHash", async () => {
    const payload = await buildBackupPayload(db, { password: "pw" });
    const s = JSON.stringify(payload);
    expect(s).not.toContain("SUPER_SECRET_NONCE");
    expect(s).not.toContain("deadbeef");
    expect(s).not.toContain("sk-should-not-export"); // settings allowlist
  });

  it("only allowlisted settings are exported", async () => {
    const payload = await buildBackupPayload(db, { password: "pw" });
    const keys = payload.settings.map((x) => x.key);
    expect(keys).toContain("theme");
    expect(keys).not.toContain("secret_api_key");
  });

  it("includeOriginals adds originals but archive stays encrypted", async () => {
    const { archive } = await exportBackup(db, { password: "pw", includeOriginals: true });
    expect(archive.meta.includesOriginals).toBe(true);
    expect(JSON.stringify(archive)).not.toContain(SENTINEL); // encrypted
    expect(archive.meta.counts.originals).toBe(1);
  });

  it("export -> import round-trip restores originals", async () => {
    const { archive } = await exportBackup(db, { password: "pw", includeOriginals: true });
    const target = await freshDb();
    const res = await importBackup(target, JSON.stringify(archive), { password: "pw" });
    expect(res.restored.documents).toBe(1);
    const doc = await target.documents.get("doc-1");
    expect(doc?.text).toContain(SENTINEL);
    expect(doc?.revision).toBe(3);
  });

  it("wrong password cannot import", async () => {
    const { archive } = await exportBackup(db, { password: "right", includeOriginals: true });
    const target = await freshDb();
    await expect(importBackup(target, archive, { password: "wrong" })).rejects.toThrow();
    expect(await target.documents.count()).toBe(0);
  });

  it("conflict mode 'skip' does not overwrite existing", async () => {
    const { archive } = await exportBackup(db, { password: "pw", includeOriginals: true });
    const target = await freshDb();
    await target.documents.put({ id: "doc-1", title: "Existing", text: "keep me", revision: 99, createdAt: 1, updatedAt: 1, findings: [] });
    const res = await importBackup(target, archive, { password: "pw", conflict: "skip" });
    expect(res.skipped).toBeGreaterThanOrEqual(1);
    expect((await target.documents.get("doc-1"))?.text).toBe("keep me");
  });

  it("conflict mode 'overwrite' replaces existing", async () => {
    const { archive } = await exportBackup(db, { password: "pw", includeOriginals: true });
    const target = await freshDb();
    await target.documents.put({ id: "doc-1", title: "Existing", text: "old", revision: 1, createdAt: 1, updatedAt: 1, findings: [] });
    await importBackup(target, archive, { password: "pw", conflict: "overwrite" });
    expect((await target.documents.get("doc-1"))?.revision).toBe(3);
  });

  it("rejects a non-backup file", async () => {
    const target = await freshDb();
    await expect(importBackup(target, "not json", { password: "pw" })).rejects.toThrow();
    await expect(importBackup(target, { hello: 1 }, { password: "pw" })).rejects.toThrow(/valid ShieldDesk backup/);
  });
});
