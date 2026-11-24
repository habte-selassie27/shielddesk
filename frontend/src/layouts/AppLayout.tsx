// src/layouts/AppLayout.tsx
import * as React from "react";
import { AppShell } from "@/src/components/layout/AppShell";
import { probeCapability } from "@/src/inference/capability";
import { refreshRemoteConfig } from "@/src/inference/config";
import { SettingsStore } from "@/src/storage/indexeddb";
import type { CapabilityStatus, ConnectivityStatus } from "@/src/domain/types";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [capability, setCapability] = React.useState<CapabilityStatus>({ status: "checking" });
  const [connectivity, setConnectivity] = React.useState<ConnectivityStatus>({
    status: typeof navigator !== "undefined" && navigator.onLine ? "online" : "offline",
  });
  const [demoMode, setDemoMode] = React.useState(false);

  React.useEffect(() => {
    probeCapability().then(setCapability);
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
    };
  }, []);

  return (
    <React.Suspense fallback={<div className="p-6">Loading...</div>}>
      <AppShell capability={capability} connectivity={connectivity} demoMode={demoMode}>
        {children}
      </AppShell>
    </React.Suspense>
  );
}
