// app/app/inspector/page.tsx
// Inference Inspector — observed source is the truth, requested mode is shown for comparison.
"use client";
import * as React from "react";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { InferenceBadge, ModeBadge } from "@/src/components/ui/InferenceBadge";
import { AuditStore } from "@/src/features/audit";
import { explainSource } from "@/src/inference/observed";
import { aggregateMetrics } from "@/src/features/metrics";
import { shortId } from "@/src/domain/ids";
import type { Run, InferenceSource } from "@/src/domain/types";

export default function InspectorPage() {
  const [runs, setRuns] = React.useState<Run[]>([]);
  const [filter, setFilter] = React.useState("all");
  const [selected, setSelected] = React.useState<Run | null>(null);

  React.useEffect(() => {
    AuditStore.list().then(setRuns).catch(() => setRuns([]));
  }, []);

  const metrics = aggregateMetrics(runs);
  const filtered = runs
    .filter((r) => {
      if (filter === "all") return true;
      return r.observedSource === filter || r.status === filter || r.requestedMode === filter;
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Inference Inspector</h1>
      <p className="text-sm text-slate-500">
        Every run shows the mode requested and the source actually observed by the Firebase AI Logic SDK. Requested mode is never presented as the truth.
      </p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><div className="text-xs text-slate-500">Observed on-device</div><div className="text-2xl font-bold">{metrics.observedLocal}</div></Card>
        <Card><div className="text-xs text-slate-500">Observed in cloud</div><div className="text-2xl font-bold">{metrics.observedCloud}</div></Card>
        <Card><div className="text-xs text-slate-500">Unknown / untrusted</div><div className="text-2xl font-bold">{metrics.observedUnknown + runs.filter((r) => r.status === "untrusted").length}</div></Card>
        <Card><div className="text-xs text-slate-500">Blocked transmissions</div><div className="text-2xl font-bold">{metrics.blockedRuns}</div></Card>
      </div>

      <div className="flex flex-wrap gap-2">
        <label htmlFor="inspector-filter" className="self-center text-sm">Filter</label>
        <select id="inspector-filter" value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800">
          <option value="all">All runs</option>
          <option value="ON_DEVICE">Observed ON_DEVICE</option>
          <option value="IN_CLOUD">Observed IN_CLOUD</option>
          <option value="untrusted">Untrusted</option>
          <option value="blocked">Blocked</option>
          <option value="only_on_device">Requested only_on_device</option>
          <option value="only_in_cloud">Requested only_in_cloud</option>
        </select>
      </div>

      <Card className="overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500">No runs recorded yet.</p>
        ) : (
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-2">Time</th><th>Task</th><th>Requested mode</th><th>Observed source</th><th>Model</th><th>Status</th><th>Latency</th><th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="py-2 text-xs">{new Date(r.createdAt).toLocaleTimeString()}</td>
                  <td>{r.task ?? "—"}</td>
                  <td><ModeBadge mode={r.requestedMode} /></td>
                  <td>{r.observedSource ? <InferenceBadge source={r.observedSource} /> : <Badge tone="amber">UNKNOWN</Badge>}</td>
                  <td className="font-mono text-xs">{r.model ?? r.modelConfig ?? "sdk-default"}</td>
                  <td>
                    <Badge tone={r.status === "succeeded" || r.status === "completed" ? "green" : r.status === "untrusted" ? "red" : "amber"}>{r.status}</Badge>
                    {((r.requestedMode === "prefer_on_device" && r.observedSource === "IN_CLOUD") || (r.requestedMode === "prefer_in_cloud" && r.observedSource === "ON_DEVICE")) && (
                      <span className="ml-1 text-xs text-amber-700">fell back</span>
                    )}
                  </td>
                  <td>{r.latencyMs ?? r.durationMs ?? "—"} ms</td>
                  <td><Button size="sm" variant="ghost" onClick={() => setSelected(r)}>Details</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true" aria-labelledby="run-detail-title">
          <div className="h-full w-full max-w-md overflow-auto bg-white p-5 shadow-xl dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 id="run-detail-title" className="text-lg font-semibold">Run details</h2>
              <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>Close</Button>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <div><dt className="text-slate-500">Run id</dt><dd className="font-mono">{shortId(selected.id, 16)}</dd></div>
              <div><dt className="text-slate-500">Requested mode</dt><dd><ModeBadge mode={selected.requestedMode} /></dd></div>
              <div><dt className="text-slate-500">Observed source</dt><dd><InferenceBadge source={(selected.observedSource ?? "UNKNOWN") as InferenceSource} /></dd></div>
              <div><dt className="text-slate-500">Status</dt><dd>{selected.status}</dd></div>
              <div><dt className="text-slate-500">Model</dt><dd>{selected.model ?? selected.modelConfig ?? "sdk-default"}</dd></div>
              <div><dt className="text-slate-500">Payload hash</dt><dd className="font-mono text-xs">{shortId(selected.payloadHash, 12)}</dd></div>
              <div><dt className="text-slate-500">Approval</dt><dd className="font-mono text-xs">{shortId(selected.approvalId, 12)}</dd></div>
              <div><dt className="text-slate-500">Input / output chars</dt><dd>{selected.inputChars ?? "—"} / {selected.outputChars ?? "—"}</dd></div>
              <div><dt className="text-slate-500">Error code</dt><dd>{selected.errorCode ?? "—"}</dd></div>
            </dl>
            <div className="mt-4 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
              <h3 className="font-medium">Why this source?</h3>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                {explainSource((selected.observedSource ?? "UNKNOWN") as InferenceSource, selected.requestedMode ?? "unknown")}
              </p>
            </div>
            <p className="mt-4 text-xs text-slate-500">No raw document text is stored in runs or shown in the Inspector.</p>
          </div>
        </div>
      )}
    </div>
  );
}
