// src/components/ui/DataLocationStrip.tsx
// Persistent trust banner — always tells the user where data is (UI.md §4.4).
// The workspace publishes state changes through a custom event so this strip
// stays honest without every page having to thread state through the shell.

import * as React from "react";
import { Badge } from "@/src/components/ui/primitives";

export type DataLocationState =
  | "idle"
  | "scanning"
  | "payload_ready"
  | "approved"
  | "running"
  | "blocked"
  | "offline"
  | "local_only"
  | "demo";

const COPY: Record<DataLocationState, string> = {
  idle: "Fail closed · observed inference source",
  scanning: "Scanning locally · raw text is not leaving this device",
  payload_ready: "Payload ready for review · nothing has been sent",
  approved: "Approved for this payload only · cloud receives the sanitized payload",
  running: "Cloud analysis running on the approved payload only",
  blocked: "Blocked · nothing was transmitted",
  offline: "Offline · cloud features paused, local features still work",
  local_only: "Verified on this device · no network request was made",
  demo: "Scripted demo output · simulated run only",
};

export function publishDataLocation(state: DataLocationState): void {
  window.dispatchEvent(new CustomEvent<DataLocationState>("shielddesk:data-location", { detail: state }));
}

export function DataLocationStrip({ demoMode = false }: { demoMode?: boolean }) {
  const [state, setState] = React.useState<DataLocationState>(demoMode ? "demo" : "idle");

  React.useEffect(() => {
    const onState = (event: Event) => setState((event as CustomEvent<DataLocationState>).detail);
    const onDemo = (event: Event) => setState((event as CustomEvent<boolean>).detail ? "demo" : "idle");
    window.addEventListener("shielddesk:data-location", onState);
    window.addEventListener("shielddesk:demo-mode", onDemo);
    return () => {
      window.removeEventListener("shielddesk:data-location", onState);
      window.removeEventListener("shielddesk:demo-mode", onDemo);
    };
  }, []);

  const copy = demoMode && state !== "demo" ? COPY.demo : COPY[state];

  return (
    <div
      className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/60"
      role="status"
      aria-live="polite"
      aria-label="Data location"
    >
      <Badge tone="teal">Raw text: on this device</Badge>
      <span className="text-slate-500 dark:text-slate-400">Cloud receives:</span>
      <Badge tone="blue">approved sanitized payload only</Badge>
      <span className="ml-auto text-slate-500 dark:text-slate-400">{copy}</span>
    </div>
  );
}
