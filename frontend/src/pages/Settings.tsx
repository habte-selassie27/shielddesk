// app/app/settings/page.tsx
"use client";
import * as React from "react";
import { Link } from "react-router-dom";
import { Card, Label, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { ThemeToggle } from "@/src/components/ui/ThemeToggle";
import { probeCapability, prepareLocalModel, getChromeVersion, configuredLocalModelLabel } from "@/src/inference/capability";
import { configuredCloudModelLabel } from "@/src/inference/adapter";
import { getConfig } from "@/src/inference/config";
import { observeAuth, signInAnonymouslyNow, signOutNow, type User } from "@/src/features/session";
import { isSyncConfigured } from "@/src/inference/sync";
import { SettingsStore, clearAllLocalData } from "@/src/storage/indexeddb";
import type { CapabilityStatus } from "@/src/domain/types";

export default function SettingsPage() {
  const [capability, setCapability] = React.useState<CapabilityStatus>({ status: "checking" });
  const [user, setUser] = React.useState<User | null>(null);
  const [demoMode, setDemoMode] = React.useState(false);
  const [progress, setProgress] = React.useState<number | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    probeCapability().then(setCapability);
    SettingsStore.get<boolean>("demoMode").then((value) => setDemoMode(Boolean(value)));
    return observeAuth(setUser);
  }, []);

  const recheck = () => probeCapability().then(setCapability);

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

  const config = getConfig();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Settings</h1>
      {notice && <p className="text-sm text-teal-700 dark:text-teal-300" role="status">{notice}</p>}

      <Card>
        <h2 className="font-semibold">Capability</h2>
        <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-slate-500">Local model</dt><dd><Badge tone={capability.status === "supported" ? "green" : "amber"}>{capability.status}</Badge></dd></div>
          <div><dt className="text-slate-500">Cloud</dt><dd>{capability.cloud ?? "unknown"}</dd></div>
          <div><dt className="text-slate-500">App Check</dt><dd>{capability.appCheck ?? "unknown"}</dd></div>
          <div><dt className="text-slate-500">Auth</dt><dd>{user ? "signed in (anonymous)" : "signed out"}</dd></div>
          <div><dt className="text-slate-500">Browser</dt><dd>{getChromeVersion() ? `Chrome ${getChromeVersion()}` : "not Chrome"}</dd></div>
        </dl>
        <p className="mt-2 text-sm text-slate-500">{capability.message}</p>
        {progress !== null && <p className="mt-2 text-sm">Downloading on-device model: {progress}%</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={recheck}>Re-check</Button>
          {capability.status === "downloadable" && (
            <Button size="sm" variant="secondary" onClick={prepare}>Prepare local model (large download)</Button>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold">SDK verification</h2>
        <p className="mt-2 text-sm text-slate-500">
          Open the labeled spike harness to run all four real hybrid modes with a fixed synthetic prompt and record the observed sources.
        </p>
        <Link to="/spike" className="mt-2 inline-block rounded-lg bg-teal-600 px-3 py-2 text-sm font-medium text-white hover:bg-teal-700">
          Open /spike
        </Link>
      </Card>

      <Card>
        <h2 className="font-semibold">Model center</h2>
        <p className="mt-2 text-sm">Cloud model: <span className="font-mono">{configuredCloudModelLabel()}</span></p>
        <p className="text-sm">Local model label: <span className="font-mono">{configuredLocalModelLabel()}</span></p>
        <p className="mt-2 text-xs text-slate-500">
          Model identifiers come from environment / Remote Config, never from feature code. Confirm the current model name before release.
        </p>
      </Card>

      <Card>
        <h2 className="font-semibold">Privacy</h2>
        <p className="mt-2 text-sm">Approval lifetime: {Math.round(config.approvalTtlMs / 1000)} seconds (read-only in this build).</p>
        <p className="text-sm">Payload cap: {config.maxPayloadChars.toLocaleString()} chars. Local input cap: {config.maxLocalChars.toLocaleString()} chars.</p>
        <p className="mt-1 text-xs text-slate-500">The placeholder map is memory-only; a reload loses it. This avoids storing originals a second time.</p>
      </Card>

      <Card>
        <h2 className="font-semibold">Appearance &amp; Demo Mode</h2>
        <div className="mt-2 flex items-center gap-3">
          <ThemeToggle />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={demoMode} onChange={(e) => toggleDemo(e.target.checked)} />
            Demo Mode (scripted, labeled outputs)
          </label>
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold">Account, sync &amp; retention</h2>
        <p className="mt-2 text-sm">Anonymous sign-in: {user ? user.uid.slice(0, 12) : "not signed in"}</p>
        <p className="text-sm">Metadata sync configured: {isSyncConfigured() ? "yes" : "no"}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {!user ? <Button size="sm" variant="secondary" onClick={() => signInAnonymouslyNow().catch(() => setNotice("Sign-in unavailable."))}>Sign in anonymously</Button> : <Button size="sm" variant="secondary" onClick={signOutNow}>Sign out</Button>}
          <Button size="sm" variant="danger" onClick={clearLocal}>Clear all local data</Button>
        </div>
        <Label className="mt-3">Remote Config</Label>
        <p className="text-xs text-slate-500">Non-sensitive flags only. Privacy gates cannot be disabled remotely.</p>
      </Card>
    </div>
  );
}
