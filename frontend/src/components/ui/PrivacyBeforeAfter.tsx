// components/ui/PrivacyBeforeAfter.tsx
// The standout demo surface: original vs exact outbound payload, from real app state.

import * as React from "react";
import { Badge } from "@/src/components/ui/primitives";

function highlightPlaceholders(text: string): React.ReactNode {
  const parts = text.split(/(\[[A-Z]+_\d+\])/g);
  return parts.map((part, index) =>
    /^\[[A-Z]+_\d+\]$/.test(part)
      ? <mark key={index} className="rounded bg-teal-200/70 px-0.5 text-teal-900 dark:bg-teal-700/50 dark:text-teal-50">{part}</mark>
      : <React.Fragment key={index}>{part}</React.Fragment>,
  );
}

export function PrivacyBeforeAfter({
  original,
  sanitized,
  hash,
  decision,
}: {
  original: string;
  sanitized: string;
  hash?: string | null;
  decision: string;
}) {
  return (
    <div className="space-y-2" data-testid="privacy-before-after">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-semibold">Privacy: before &amp; after</h4>
        <Badge tone="teal">Original preserved locally</Badge>
        <Badge tone="blue">Outbound: sanitized only</Badge>
        <Badge tone={decision === "Approved" ? "green" : "amber"}>Firewall: {decision}</Badge>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 dark:border-slate-700">
          <p className="border-b border-slate-200 px-2 py-1 text-xs font-medium text-slate-500 dark:border-slate-700">Original document</p>
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words p-2 font-mono text-xs">{original}</pre>
        </div>
        <div className="rounded-lg border border-teal-200 dark:border-teal-900">
          <p className="border-b border-teal-200 px-2 py-1 text-xs font-medium text-teal-700 dark:border-teal-900 dark:text-teal-300">Sanitized payload (exact bytes)</p>
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words p-2 font-mono text-xs">{highlightPlaceholders(sanitized)}</pre>
        </div>
      </div>
      {hash && <p className="break-all font-mono text-[11px] text-slate-500">SHA-256: {hash}</p>}
      <p className="text-xs text-slate-500">Only the right-hand text is eligible for transmission, and only after your approval.</p>
    </div>
  );
}
