// src/layouts/AppLayout.tsx
import * as React from "react";
import { AppShell } from "@/src/components/layout/AppShell";
import { probeCapability } from "@/src/inference/capability";
import { clearAppCheckProbe } from "@/src/inference/firebaseClient";
import { refreshRemoteConfig } from "@/src/inference/config";
import { SettingsStore } from "@/src/storage/indexeddb";
import type { CapabilityStatus, ConnectivityStatus } from "@/src/domain/types";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [capability, setCapability] = React.useState<CapabilityStatus>({ status: "checking" });
  const [connectivity, setConnectivity] = React.useState<ConnectivityStatus>({
    status: typeof navigator !== "undefined" && navigator.onLine ? "online" : "offline",
  });
  const [demoMode, setDemoMode] = React.useState(false);
  const [showCapabilityDialog, setShowCapabilityDialog] = React.useState(false);

  React.useEffect(() => {
    const refresh = () => void probeCapability().then(setCapability);
    const recheck = () => { clearAppCheckProbe(); refresh(); };
    const onFocus = () => refresh();
    refresh();
    void SettingsStore.get<boolean>("capabilityDialogSeen").then((seen) => {
      if (!seen) setShowCapabilityDialog(true);
    }).catch(() => undefined);
    window.addEventListener("shielddesk:recheck-capability", recheck);
    window.addEventListener("focus", onFocus);
    void refreshRemoteConfig();
    SettingsStore.get<boolean>("demoMode").then((value) => setDemoMode(Boolean(value))).catch(() => undefined);
    const onDemo = (event: Event) => setDemoMode(Boolean((event as CustomEvent<boolean>).detail));
    window.addEventListener("shielddesk:demo-mode", onDemo);
    const update = () => setConnectivity({ status: navigator.onLine ? "online" : "offline" });
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("shielddesk:demo-mode", onDemo);
      window.removeEventListener("shielddesk:recheck-capability", recheck);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const dismissCapabilityDialog = () => {
    setShowCapabilityDialog(false);
    void SettingsStore.set("capabilityDialogSeen", true);
  };

  return (
    <React.Suspense fallback={<div className="p-6">Loading...</div>}>
      <AppShell capability={capability} connectivity={connectivity} demoMode={demoMode}>
        {children}
      </AppShell>
      {showCapabilityDialog && capability.status !== "checking" && (
        <div className="pointer-events-none fixed bottom-4 right-4 z-40 w-[min(28rem,calc(100vw-2rem))]" role="note" aria-labelledby="capability-title">
          <div className="pointer-events-none rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <h2 id="capability-title" className="text-lg font-semibold">Capability check</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              ShieldDesk reports what this browser can actually do. Nothing is assumed.
            </p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4"><dt>Browser</dt><dd className="text-right">{capability.browserMajor ? `Chrome ${capability.browserMajor}` : "not detected"}</dd></div>
              <div className="flex justify-between gap-4"><dt>On-device model</dt><dd className="text-right">{capability.status}</dd></div>
              <div className="flex justify-between gap-4"><dt>Cloud</dt><dd className="text-right">{connectivity.status}</dd></div>
              <div className="flex justify-between gap-4"><dt>App Check</dt><dd className="text-right">{capability.appCheck ?? "unknown"}</dd></div>
            </dl>
            {capability.message && <p className="mt-3 text-xs text-slate-500">{capability.message}</p>}
            <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
              {capability.status === "supported"
                ? "On-device inference is available. Local-only runs stay on this device."
                : "Local-only runs will be blocked, never silently sent to the cloud. Rules-based scanning still works."}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="pointer-events-auto rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600" onClick={dismissCapabilityDialog}>Continue</button>
            </div>
          </div>
        </div>
      )}
    </React.Suspense>
  );
}
