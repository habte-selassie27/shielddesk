// app/app/storage/page.tsx
"use client";
import * as React from "react";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { DocumentStore, RunStore, AuditEventStore, SettingsStore, getDb, dbHealthCheck, getStorageEstimate, requestPersistentStorage, BackupStore } from "@/src/storage/indexeddb";
import { exportBackup, importBackup, type ConflictMode } from "@/src/storage/backup";
import { getSyncStatus, drainSync } from "@/src/lib/sync/syncEngine";
import { isSyncEnabled, setSyncEnabled } from "@/src/lib/sync/syncPolicy";
import { isSyncConfigured } from "@/src/inference/sync";
import { getFirebaseFirestore } from "@/src/inference/firebaseClient";
import { getConfig } from "@/src/inference/config";
import type { DbHealth, StorageEstimate } from "@/src/storage/indexeddb";

export default function StoragePage() {
  const [health, setHealth] = React.useState<DbHealth | null>(null);
  const [estimate, setEstimate] = React.useState<StorageEstimate | null>(null);
  const [counts, setCounts] = React.useState({ documents: 0, runs: 0, audit: 0, backups: 0 });
  const [sync, setSync] = React.useState<Awaited<ReturnType<typeof getSyncStatus>> | null>(null);
  const [cloudSync, setCloudSync] = React.useState(false);
  const [backendStatus, setBackendStatus] = React.useState<"checking" | "ok" | "unavailable" | "disabled">("checking");
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [exportPassword, setExportPassword] = React.useState("");
  const [includeOriginals, setIncludeOriginals] = React.useState(false);
  const [importPassword, setImportPassword] = React.useState("");
  const [conflict, setConflict] = React.useState<ConflictMode>("skip");
  const importRef = React.useRef<HTMLInputElement>(null);

  const refresh = React.useCallback(async () => {
    try {
      const db = await getDb();
      setHealth(await dbHealthCheck());
      setEstimate(await getStorageEstimate());
      const [docs, runs, audit, backups] = await Promise.all([
        DocumentStore.list(), RunStore.list(), AuditEventStore.list(), BackupStore.list(),
      ]);
      setCounts({ documents: docs.length, runs: runs.length, audit: audit.length, backups: backups.length });
      setCloudSync(await isSyncEnabled());
      setSync(await getSyncStatus());
      const cfg = getConfig();
      if (!cfg.enableBackend) {
        setBackendStatus("disabled");
      } else {
        try {
          const res = await fetch(`${cfg.backendUrl.replace(/\/$/, "")}/api/v1/health`);
          setBackendStatus(res.ok ? "ok" : "unavailable");
        } catch {
          setBackendStatus("unavailable");
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Storage check failed.");
    }
  }, []);

  React.useEffect(() => { void refresh(); }, [refresh]);

  const formatBytes = (n: number | null) => n === null ? "—" : `${(n / 1024 / 1024).toFixed(2)} MB`;

  const doExport = async () => {
    if (!exportPassword) { setError("A backup password is required."); return; }
    setBusy(true); setError(null); setNotice(null);
    try {
      const db = await getDb();
      const { archive, filename } = await exportBackup(db, { password: exportPassword, includeOriginals });
      const blob = new Blob([JSON.stringify(archive)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = filename; a.click();
      URL.revokeObjectURL(url);
      await BackupStore.add({ id: `backup-${Date.now()}`, createdAt: archive.meta.createdAt, version: archive.formatVersion, includesOriginals: archive.meta.includesOriginals, counts: archive.meta.counts, sizeBytes: blob.size });
      setNotice(`Encrypted backup exported (${Object.values(archive.meta.counts).reduce((a, b) => a + b, 0)} records). Password is not stored.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed.");
    } finally { setBusy(false); }
  };

  const doImport = async (file: File | undefined) => {
    if (!file) return;
    if (!importPassword) { setError("The backup password is required to import."); return; }
    setBusy(true); setError(null); setNotice(null);
    try {
      const text = await file.text();
      const db = await getDb();
      const result = await importBackup(db, text, { password: importPassword, conflict, importOriginals: true });
      setNotice(`Imported ${result.restored.documents} documents, ${result.restored.runs} runs, ${result.restored.audit} audit events, ${result.restored.settings} settings. Skipped ${result.skipped}.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed.");
    } finally { setBusy(false); if (importRef.current) importRef.current.value = ""; }
  };

  const doClear = async () => {
    if (!window.confirm("Clear all local data on this device? This cannot be undone.")) return;
    setBusy(true);
    try {
      await (await import("@/src/storage/indexeddb")).clearAllLocalData();
      setNotice("All local data cleared. One data-cleared audit event remains.");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Clear failed.");
    } finally { setBusy(false); }
  };

  const doPersist = async () => {
    const ok = await requestPersistentStorage();
    setNotice(ok ? "Persistent storage requested and granted." : "Persistent storage was not granted by this browser.");
    await refresh();
  };

  const doSyncNow = async () => {
    setBusy(true);
    try {
      const report = await drainSync();
      setSync(await getSyncStatus());
      setNotice(`Sync finished: ${report.progress.succeeded} delivered, ${report.progress.failed} failed, ${report.progress.deadLettered} dead-lettered.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sync failed.");
    } finally { setBusy(false); }
  };

  const toggleCloudSync = async (enabled: boolean) => {
    setCloudSync(enabled);
    await setSyncEnabled(enabled);
    setSync(await getSyncStatus());
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Storage Center</h1>
      <p className="text-sm text-slate-500">
        Local-first status, database health, synchronization and encrypted backups. Counts only — contents are never displayed here.
      </p>
      {notice && <p className="text-sm text-teal-700 dark:text-teal-300" role="status">{notice}</p>}
      {error && <p className="text-sm text-red-700 dark:text-red-300" role="alert">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><div className="text-xs text-slate-500">Local DB</div><div className="text-lg font-bold">{health?.ok ? "healthy" : "unhealthy"}</div><p className="text-xs text-slate-500">version {health?.version ?? "—"}</p></Card>
        <Card><div className="text-xs text-slate-500">Documents</div><div className="text-2xl font-bold">{counts.documents}</div></Card>
        <Card><div className="text-xs text-slate-500">Runs</div><div className="text-2xl font-bold">{counts.runs}</div></Card>
        <Card><div className="text-xs text-slate-500">Audit events</div><div className="text-2xl font-bold">{counts.audit}</div></Card>
      </div>

      <Card>
        <h2 className="font-semibold">Local database (IndexedDB / Dexie)</h2>
        <p className="mt-2 text-sm">Status: <Badge tone={health?.ok ? "green" : "red"}>{health?.ok ? "ok" : "failed"}</Badge> · Stores: {health?.stores.join(", ") ?? "—"}</p>
        <p className="mt-1 text-sm">Usage: {formatBytes(estimate?.usage ?? null)} of {formatBytes(estimate?.quota ?? null)} · persisted: {estimate?.persisted ? "yes" : "no"}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={doPersist}>Request persistent storage</Button>
          <Button size="sm" variant="secondary" onClick={refresh}>Re-check</Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Persistent storage is best-effort and can still be evicted by the browser. IndexedDB is not a permanent archive.</p>
      </Card>

      <Card>
        <h2 className="font-semibold">PostgreSQL metadata backend</h2>
        <p className="mt-2 text-sm">Configured: {getConfig().enableBackend ? "yes" : "no"} · Status: <Badge tone={backendStatus === "ok" ? "green" : backendStatus === "disabled" ? "slate" : "amber"}>{backendStatus}</Badge></p>
        <p className="mt-1 text-xs text-slate-500">Backend stores metadata only. It never receives raw document text, titles or placeholder maps.</p>
      </Card>

      <Card>
        <h2 className="font-semibold">Firestore real-time sync</h2>
        <p className="mt-2 text-sm">Configured: {isSyncConfigured() ? "yes" : "no"} · Cloud sync: <Badge tone={cloudSync ? "green" : "slate"}>{cloudSync ? "on" : "off"}</Badge></p>
        <p className="mt-1 text-sm">Pending: {sync?.pending ?? 0} · failed: {sync?.failed ?? 0} · dead-lettered: {sync?.deadLettered ?? 0} · synced: {sync?.synced ?? 0}</p>
        <p className="mt-1 text-xs text-slate-500">Last sync: {sync?.lastSyncAt ? new Date(sync.lastSyncAt).toLocaleString() : "never"}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => toggleCloudSync(!cloudSync)}>{cloudSync ? "Turn sync off" : "Turn sync on"}</Button>
          <Button size="sm" variant="secondary" onClick={doSyncNow} disabled={busy}>Sync now</Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Default off. Every synchronized record passes an allowlist validator before delivery.</p>
      </Card>

      <Card>
        <h2 className="font-semibold">Encrypted backups</h2>
        <p className="mt-2 text-xs text-slate-500">AES-256-GCM with a PBKDF2 passphrase. Originals are excluded unless you opt in. The password is never stored.</p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-sm">Export password<input type="password" value={exportPassword} onChange={(e) => setExportPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800" autoComplete="new-password" /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeOriginals} onChange={(e) => setIncludeOriginals(e.target.checked)} /> Include original documents (still encrypted)</label>
            <Button size="sm" onClick={doExport} disabled={busy}>Export encrypted backup</Button>
          </div>
          <div className="space-y-2">
            <input ref={importRef} type="file" accept="application/json" className="text-sm" onChange={(e) => doImport(e.target.files?.[0])} />
            <label className="block text-sm">Import password<input type="password" value={importPassword} onChange={(e) => setImportPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800" autoComplete="current-password" /></label>
            <label className="block text-sm">Conflict mode<select value={conflict} onChange={(e) => setConflict(e.target.value as ConflictMode)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"><option value="skip">Skip existing</option><option value="overwrite">Overwrite</option><option value="keep-both">Keep both</option></select></label>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">Stored backup metadata: {counts.backups}. Backups are downloaded; the archive itself is not kept in IndexedDB.</p>
      </Card>

      <Card>
        <h2 className="font-semibold">Maintenance</h2>
        <p className="mt-2 text-sm text-slate-500">Retention and selective cleanup are handled locally. Clearing wipes every store and writes one final data-cleared audit event.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="danger" onClick={doClear} disabled={busy}>Clear all local data</Button>
        </div>
      </Card>
    </div>
  );
}
