import { describe, it, expect, vi, beforeEach } from "vitest";
import { SettingsStore, OutboxStore, clearAllLocalData } from "@/src/storage/indexeddb";
import { EventAuditStore } from "@/src/features/audit";
import { isSyncEnabled, setSyncEnabled } from "@/src/lib/sync/syncPolicy";
import { drainSync, getSyncStatus } from "@/src/lib/sync/syncEngine";

vi.mock("@/src/lib/sync/syncTargets", () => ({
  deliverToFirestore: vi.fn().mockResolvedValue({ ok: true }),
  deliverToBackend: vi.fn().mockResolvedValue({ ok: true }),
}));

describe("sync engine", () => {
  beforeEach(async () => {
    await clearAllLocalData();
    await SettingsStore.set("cloudSyncEnabled", false);
  });

  it("is off by default and does not queue audit events", async () => {
    expect(await isSyncEnabled()).toBe(false);
    await EventAuditStore.append({ type: "scan", severity: "success", message: "done", meta: { findings: 1 } });
    expect((await OutboxStore.list()).length).toBe(0);
  });

  it("queues and drains an audit event when enabled", async () => {
    await setSyncEnabled(true);
    await EventAuditStore.append({ type: "scan", severity: "success", message: "done", meta: { findings: 1 } });
    expect((await OutboxStore.pending()).length).toBe(1);

    const report = await drainSync({ online: true });
    expect(report.progress.succeeded).toBe(1);
    expect(report.progress.failed).toBe(0);
    expect((await OutboxStore.pending()).length).toBe(0);

    const status = await getSyncStatus();
    expect(status.synced).toBe(1);
  });

  it("leaves work pending while offline", async () => {
    await setSyncEnabled(true);
    await EventAuditStore.append({ type: "scan", severity: "success", message: "done", meta: { findings: 1 } });

    const report = await drainSync({ online: false });
    expect(report.offline).toBe(true);
    expect((await OutboxStore.pending()).length).toBe(1);
  });
});
