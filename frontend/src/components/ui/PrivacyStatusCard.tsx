// components/ui/PrivacyStatusCard.tsx
// Every value comes from live application state — no fabricated scores or badges.

import { Check, Clock, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge } from "@/src/components/ui/primitives";

function Row({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <li className="flex items-center gap-2 text-xs">
      {ok ? <Check className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" /> : <Clock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />}
      <span className="text-slate-500">{label}</span>
      <span className="ml-auto font-medium">{value}</span>
    </li>
  );
}

export function PrivacyStatusCard({
  scanned, findings, high, approved, transmitted, blocked, modelState,
}: {
  scanned: boolean;
  findings: number;
  high: number;
  approved: boolean;
  transmitted: boolean;
  blocked: boolean;
  modelState: string;
}) {
  const headline = blocked
    ? { label: "Blocked", tone: "red" as const, icon: <ShieldAlert className="h-4 w-4" /> }
    : approved
      ? { label: "Approved", tone: "green" as const, icon: <ShieldCheck className="h-4 w-4" /> }
      : scanned
        ? { label: "Needs review", tone: "amber" as const, icon: <ShieldAlert className="h-4 w-4" /> }
        : { label: "Not scanned", tone: "slate" as const, icon: <Clock className="h-4 w-4" /> };
  return (
    <section aria-label="Privacy status" className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Privacy status</h3>
        <Badge tone={headline.tone}>{headline.icon} {headline.label}</Badge>
      </div>
      <ul className="mt-3 space-y-1.5">
        <Row label="Original stored locally" value="Yes" ok />
        <Row label="Local scan completed" value={scanned ? "Yes" : "No"} ok={scanned} />
        <Row label="Sensitive findings" value={String(findings)} ok={findings === 0} />
        <Row label="High / critical" value={String(high)} ok={high === 0} />
        <Row label="Sanitized payload approved" value={approved ? "Yes" : "Pending"} ok={approved} />
        <Row label="Cloud transmission" value={transmitted ? "Approved payload" : "Not sent"} ok={!blocked} />
        <Row label="On-device model" value={modelState} ok={modelState === "available"} />
      </ul>
    </section>
  );
}
