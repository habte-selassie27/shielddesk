// src/components/ui/DataLocationStrip.tsx
// Persistent trust banner — always tells the user where data is (Part 11.2).

import { Badge } from "@/src/components/ui/primitives";

export function DataLocationStrip({ demoMode = false }: { demoMode?: boolean }) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/60"
      role="note"
      aria-label="Data location"
    >
      <Badge tone="teal">Raw text: on this device</Badge>
      <span className="text-slate-500 dark:text-slate-400">Cloud receives:</span>
      <Badge tone="blue">approved sanitized payload only</Badge>
      <span className="ml-auto text-slate-500 dark:text-slate-400">
        {demoMode ? "Scripted demo output" : "Fail closed · observed inference source"}
      </span>
    </div>
  );
}
