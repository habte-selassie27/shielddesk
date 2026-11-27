// app/app/settings/page.tsx
"use client";
import * as React from "react";
import { Link } from "react-router-dom";
import { Card, Label, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { ThemeToggle } from "@/src/components/ui/ThemeToggle";
import { probeCapability, prepareLocalModel, getChromeVersion, configuredLocalModelLabel } from "@/src/inference/capability";
import { configuredCloudModelLabel } from "@/src/inference/adapter";
import { clearAppCheckProbe } from "@/src/inference/firebaseClient";
import { getConfig } from "@/src/inference/config";
import { observeAuth, signInAnonymouslyNow, signOutNow, type User } from "@/src/features/session";
import { isSyncConfigured } from "@/src/inference/sync";
import { isSyncEnabled, setSyncEnabled } from "@/src/lib/sync/syncPolicy";
import { drainSync, getSyncStatus } from "@/src/lib/sync/syncEngine";
import { SettingsStore, DocumentStore, RunStore, clearAllLocalData } from "@/src/storage/indexeddb";
import type { CapabilityStatus } from "@/src/domain/types";

export default function SettingsPage() {
  const [capability, setCapability] = React.useState<CapabilityStatus>({ status: "checking" });
  const [user, setUser] = React.useState<User | null>(null);
  const [demoMode, setDemoMode] = React.useState(false);
  const [progress, setProgress] = React.useState<number | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [rememberMap, setRememberMap] = React.useState(false);
  const [storageCounts, setStorageCounts] = React.useState({ documents: 0, runs: 0 });
  const [cloudSyncEnabled, setCloudSyncEnabled] = React.useState(false);
  const [syncStatus, setSyncStatus] = React.useState<Awaited<ReturnType<typeof getSyncStatus>> | null>(null);

  React.useEffect(() => {
    probeCapability().then(setCapability);
    SettingsStore.get<boolean>("demoMode").then((value) => setDemoMode(Boolean(value)));
    SettingsStore.get<boolean>("rememberMap").then((value) => setRememberMap(Boolean(value))).catch(() => undefined);
    isSyncEnabled().then(setCloudSyncEnabled).catch(() => undefined);
    getSyncStatus().then(setSyncStatus).catch(() => undefined);
    void Promise.all([DocumentStore.list(), RunStore.list()]).then(([docs, runs]) => {
      setStorageCounts({ documents: docs.length, runs: runs.length });
    }).catch(() => undefined);
    return observeAuth(setUser);
  }, []);

  const recheck = async () => {
    clearAppCheckProbe();
    setCapability(await probeCapability());
  };

  const prepare = async () => {
    setProgress(0);
    await prepareLocalModel((fraction) => setProgress(Math.round(fraction * 100)));
    setProgress(null);
    recheck();
  };

  const toggleDemo = async (enabled: boolean) => {
    setDemoMode(enabled);
    await SettingsStore.set("demoMode", enabled);
    window.dispatchEvent(new CustomEvent("shielddesk:demo-mode", { detail: enabled }));
    setNotice(enabled ? "Demo Mode on. Scripted outputs are labeled and never claim a real source." : "Demo Mode off.");
  };

  const clearLocal = async () => {
    await clearAllLocalData();
    setNotice("All local data cleared.");
  };

  const toggleCloudSync = async (enabled: boolean) => {
    setCloudSyncEnabled(enabled);
    await setSyncEnabled(enabled);
    const report = await drainSync();
    setSyncStatus(await getSyncStatus());
    setNotice(enabled
      ? `Cloud sync on. ${report.progress.succeeded} record(s) delivered, ${report.progress.failed} failed.`
      : "Cloud sync off. Local data stays on this device.");
  };

  const runSyncNow = async () => {
    const report = await drainSync();
    setSyncStatus(await getSyncStatus());
    setNotice(`Sync finished: ${report.progress.succeeded} delivered, ${report.progress.failed} failed, ${report.progress.deadLettered} dead-lettered.`);
  };

  const config = getConfig();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Settings</h1>
      {notice && <p className="text-sm text-teal-700 dark:text-teal-300" role="status">{notice}</p>}

      <nav aria-label="Settings sections" className="sticky top-2 z-10 flex flex-wrap gap-2 rounded-lg border border-slate-200 bg-white/90 p-2 text-xs backdrop-blur dark:border-slate-700 dark:bg-slate-900/90">
        {[
          ["capability", "Capability"], ["sdk", "SDK verification"], ["models", "Model center"],
          ["privacy", "Privacy"], ["appearance", "Appearance"], ["account", "Account"],
          ["storage", "Storage"], ["about", "About"],
        ].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800">{label}</a>
        ))}
      </nav>

      <Card id="capability">
        <h2 className="font-semibold">Capability</h2>
        <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-slate-500">Local model</dt><dd><Badge tone={capability.status === "supported" ? "green" : "amber"}>{capability.status}</Badge></dd></div>
          <div><dt className="text-slate-500">Cloud</dt><dd>{capability.cloud ?? "unknown"}</dd></div>
          <div><dt className="text-slate-500">App Check</dt><dd>{capability.appCheck ?? "unknown"}</dd></div>
          <div><dt className="text-slate-500">Auth</dt><dd>{user ? "signed in (anonymous)" : "signed out"}</dd></div>
          <div><dt className="text-slate-500">Browser</dt><dd>{getChromeVersion() ? `Chrome ${getChromeVersion()}` : "not Chrome"}</dd></div>
        </dl>
        <p className="mt-2 text-sm text-slate-500">{capability.message}</p>
        <p className="mt-1 text-xs text-slate-500">
          App Check token acquired: {capability.appCheck === "token_ok" ? "yes" : capability.appCheck === "token_failed" ? "no" : "unknown"}.
          Cloud runs fail closed without it.
        </p>
        <ul className="mt-2 list-disc pl-5 text-xs text-slate-500">
          <li>Prompt API present: {capability.apiPresent ? "yes" : "no"}</li>
          <li>Browser support: {capability.browserSupported ? "yes" : "no/unknown"}</li>
          <li>Last checked: {capability.checkedAt ? new Date(capability.checkedAt).toLocaleTimeString() : "not yet"}</li>
        </ul>
        {progress !== null && <p className="mt-2 text-sm">Downloading on-device model: {progress}%</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={recheck}>Re-check</Button>
          {capability.status === "downloadable" && (
            <Button size="sm" variant="secondary" onClick={prepare}>Prepare local model (large download)</Button>
          )}
        </div>
      </Card>

      <Card id="sdk">
        <h2 className="font-semibold">SDK verification</h2>
        <p className="mt-2 text-sm text-slate-500">
          Open the labeled spike harness to run all four real hybrid modes with a fixed synthetic prompt and record the observed sources.
        </p>
        <Link to="/spike" className="mt-2 inline-block rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800">
          Open /spike
        </Link>
      </Card>

      <Card id="models">
        <h2 className="font-semibold">Model center</h2>
        <p className="mt-2 text-sm">Cloud model: <span className="font-mono">{configuredCloudModelLabel()}</span></p>
        <p className="text-sm">Local model label: <span className="font-mono">{configuredLocalModelLabel()}</span></p>
        <p className="mt-2 text-xs text-slate-500">
          Model identifiers come from environment / Remote Config, never from feature code. Confirm the current model name before release.
        </p>
      </Card>

      <Card id="privacy">
        <h2 className="font-semibold">Privacy</h2>
        <p className="mt-2 text-sm">Approval lifetime: {Math.round(config.approvalTtlMs / 1000)} seconds (read-only in this build).</p>
        <p className="text-sm">Payload cap: {config.maxPayloadChars.toLocaleString()} chars. Local input cap: {config.maxLocalChars.toLocaleString()} chars.</p>
        <p className="text-sm">Cloud kill switch: {config.killCloudRuns ? "ON (all cloud-capable modes blocked)" : "off"}.</p>
        <p className="mt-1 text-xs text-slate-500">
          Remote Config source: {config.source} · last fetch: {config.lastFetchAt ? new Date(config.lastFetchAt).toLocaleTimeString() : "never"}.
        </p>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={rememberMap}
            onChange={async (e) => {
              const next = e.target.checked;
              setRememberMap(next);
              await SettingsStore.set("rememberMap", next);
              setNotice(next
                ? "Placeholder mapping will be remembered on this device. A reload can now re-identify responses locally."
                : "Placeholder mapping stays in memory only.");
            }}
          />
          Remember placeholder mapping on this device
        </label>
        <p className="mt-1 text-xs text-slate-500">
          Off by default: originals are then held only in memory. Turning this on stores the local map in IndexedDB — convenient, but more local exposure.
        </p>
      </Card>

      <Card id="appearance">
        <h2 className="font-semibold">Appearance &amp; Demo Mode</h2>
        <div className="mt-2 flex items-center gap-3">
          <ThemeToggle />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={demoMode} onChange={(e) => toggleDemo(e.target.checked)} />
            Demo Mode (scripted, labeled outputs)
          </label>
        </div>
      </Card>

      <Card id="account">
        <h2 className="font-semibold">Account, sync &amp; retention</h2>
        <p className="mt-2 text-sm">Anonymous sign-in: {user ? user.uid.slice(0, 12) : "not signed in"}</p>
        <p className="text-sm">Metadata sync configured: {isSyncConfigured() ? "yes" : "no"}</p>
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={cloudSyncEnabled} onChange={(e) => toggleCloudSync(e.target.checked)} />
          Cloud synchronization (off by default)
        </label>
        <p className="mt-1 text-xs text-slate-500">
          Default off. When on, only allowlisted metadata is queued locally and delivered with retry/backoff.
          Pending: {syncStatus?.pending ?? 0} · failed: {syncStatus?.failed ?? 0} · dead-lettered: {syncStatus?.deadLettered ?? 0}.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={runSyncNow}>Sync now</Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {!user ? <Button size="sm" variant="secondary" onClick={() => signInAnonymouslyNow().catch(() => setNotice("Sign-in unavailable."))}>Sign in anonymously</Button> : <Button size="sm" variant="secondary" onClick={signOutNow}>Sign out</Button>}
          <Button size="sm" variant="danger" onClick={clearLocal}>Clear all local data</Button>
        </div>
        <Label className="mt-3">Remote Config</Label>
        <p className="text-xs text-slate-500">Non-sensitive flags only. Privacy gates cannot be disabled remotely.</p>
      </Card>

      <Card id="storage">
        <h2 className="font-semibold">Storage</h2>
        <p className="mt-2 text-sm">Documents on this device: {storageCounts.documents} · recorded runs: {storageCounts.runs}.</p>
        <p className="text-xs text-slate-500">Counts only — contents are never displayed here.</p>
      </Card>

      <Card id="about">
        <h2 className="font-semibold">About</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          ShieldDesk is a defense-in-depth privacy tool, not a compliance certification. Raw text stays in this browser;
          the cloud only receives a payload you approved. Detection can miss sensitive information — review everything.
        </p>
        <p className="mt-1 text-xs text-slate-500">Licensed Apache-2.0. Built for BuildHybridAI 2026.</p>
      </Card>
    </div>
  );
}
