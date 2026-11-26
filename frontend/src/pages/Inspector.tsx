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
import type { Run, InferenceSource, InferenceModeId, AuditEvent } from "@/src/domain/types";
import { buildTrace } from "@/src/features/requestPipeline";
import { executeInference } from "@/src/inference/adapter";
import { scanText } from "@/src/privacy/scanner";

export default function InspectorPage() {
  const [runs, setRuns] = React.useState<Run[]>([]);
  const [filter, setFilter] = React.useState("all");
  const [selected, setSelected] = React.useState<Run | null>(null);
  const [events, setEvents] = React.useState<AuditEvent[]>([]);
  const [labText, setLabText] = React.useState("Explain in one sentence why local inference can protect privacy.");
  const [labDeclared, setLabDeclared] = React.useState(false);
  const [labRows, setLabRows] = React.useState<Array<{ mode: InferenceModeId; source: string; ms: number; ok: boolean; detail: string }>>([]);
  const [labBusy, setLabBusy] = React.useState(false);

  React.useEffect(() => {
    AuditStore.list().then(setRuns).catch(() => setRuns([]));
    import("@/src/features/audit").then(({ EventAuditStore }) => {
      EventAuditStore.list().then(setEvents).catch(() => undefined);
    });
  }, []);

  const metrics = aggregateMetrics(runs);
  const total = runs.length;
  const succeeded = runs.filter((r) => r.status === "succeeded" || r.status === "completed").length;
  const failed = runs.filter((r) => r.status === "failed" || r.status === "untrusted").length;
  const latencies = runs.map((r) => r.latencyMs ?? r.durationMs).filter((n): n is number => typeof n === "number");
  const avgLatency = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null;
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const fallbackCount = runs.filter((r) =>
    (r.requestedMode === "prefer_on_device" && r.observedSource === "IN_CLOUD") ||
    (r.requestedMode === "prefer_in_cloud" && r.observedSource === "ON_DEVICE"),
  ).length;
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

      <Card>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span><strong>{total}</strong> attempts</span>
          <span><strong>{succeeded}</strong> succeeded</span>
          <span><strong>{failed}</strong> failed/untrusted</span>
          <span><strong>{avgLatency ?? "—"}</strong> ms avg</span>
          <span><strong>{fallbackCount}</strong> observed fallbacks</span>
          <span className="text-teal-700 dark:text-teal-300">on-device {pct(metrics.observedLocal)}%</span>
          <span className="text-blue-700 dark:text-blue-300">cloud {pct(metrics.observedCloud)}%</span>
          <span className="text-amber-700 dark:text-amber-300">blocked {pct(metrics.blockedRuns)}%</span>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Blocked firewall decisions are counted separately from executed inference. A fallback is only labelled when the requested and observed sources differ.
        </p>
      </Card>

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
                <th className="py-2">Time</th><th>Request ID</th><th>Task</th><th>Requested mode</th><th>Observed source</th><th>Model</th><th>Status</th><th>Latency</th><th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="py-2 text-xs">{new Date(r.createdAt).toLocaleTimeString()}</td>
                  <td className="font-mono text-[11px]">{r.requestId ? r.requestId.slice(0, 14) : "—"}</td>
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
              <div><dt className="text-slate-500">Request id</dt><dd className="font-mono">{selected.requestId ?? "—"}</dd></div>
              <div><dt className="text-slate-500">Privacy policy</dt><dd>{selected.privacyPolicy ?? selected.policy}</dd></div>
              <div><dt className="text-slate-500">Findings / redactions</dt><dd>{selected.findingsCount ?? "—"} / {selected.redactionCount ?? "—"}</dd></div>
              <div><dt className="text-slate-500">Fallback observed</dt><dd>{selected.fallback ? "yes" : "no"}</dd></div>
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
              <p className="mt-2 text-xs text-slate-500">Privacy policy: {selected.policy === "local-only" ? "Strict Local" : selected.policy === "approved-hybrid" ? "Sanitized Hybrid" : "Application policy"}</p>
            </div>
            <div className="mt-4 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
              <h3 className="font-medium">Execution timeline</h3>
              <ol className="mt-2 space-y-2 border-l border-slate-300 pl-3 dark:border-slate-600">
                {buildTrace(selected, events).map((step, index) => (
                  <li key={`${step.stage}-${index}`} className="relative text-xs">
                    <span className="absolute -left-[17px] top-1 h-2 w-2 rounded-full bg-teal-500" aria-hidden="true" />
                    <div className="font-medium">{step.label}</div>
                    <div className="text-slate-500">{step.detail}</div>
                    <time className="text-slate-500 dark:text-slate-400">{new Date(step.at).toLocaleTimeString()}</time>
                  </li>
                ))}
              </ol>
            </div>
            <p className="mt-4 text-xs text-slate-500">No raw document text is stored in runs or shown in the Inspector.</p>
          </div>
        </div>
      )}
      <Card>
        <h2 className="font-semibold">Hybrid Inference Lab</h2>
        <p className="mt-1 text-xs text-slate-500">
          Compare the four Firebase AI Logic modes on non-sensitive text. The observed source comes from the SDK response.
        </p>
        <textarea
          value={labText}
          onChange={(e) => { setLabText(e.target.value); setLabRows([]); }}
          rows={2}
          aria-label="Lab prompt"
          className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
          autoComplete="off"
          spellCheck={false}
        />
        <label className="mt-2 flex items-center gap-2 text-xs">
          <input type="checkbox" checked={labDeclared} onChange={(e) => setLabDeclared(e.target.checked)} />
          This text is not confidential
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          {(["only_on_device", "prefer_on_device", "prefer_in_cloud", "only_in_cloud"] as InferenceModeId[]).map((mode) => (
            <Button
              key={mode}
              size="sm"
              variant="secondary"
              disabled={labBusy || !labDeclared || scanText(labText).some((f) => f.severity === "high" || f.severity === "critical")}
              onClick={async () => {
                setLabBusy(true);
                try {
                  const res = await executeInference({ mode, prompt: labText, timeoutMs: 30_000 });
                  setLabRows((prev) => [...prev.filter((r) => r.mode !== mode), {
                    mode, source: res.observedSource, ms: res.latencyMs, ok: true, detail: res.text.slice(0, 160),
                  }]);
                } catch (error) {
                  setLabRows((prev) => [...prev.filter((r) => r.mode !== mode), {
                    mode, source: "UNKNOWN", ms: 0, ok: false,
                    detail: error instanceof Error ? error.message.slice(0, 80) : "Mode unavailable",
                  }]);
                } finally {
                  setLabBusy(false);
                }
              }}
            >
              {mode}
            </Button>
          ))}
        </div>
        {labRows.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr className="text-left text-slate-500"><th className="py-1">Mode</th><th>Observed</th><th>Latency</th><th>Result</th></tr></thead>
              <tbody>
                {labRows.map((row) => (
                  <tr key={row.mode} className="border-t border-slate-200 dark:border-slate-700">
                    <td className="font-mono text-xs">{row.mode}</td>
                    <td>{row.ok ? <InferenceBadge source={row.source as InferenceSource} /> : "unavailable"}</td>
                    <td>{row.ms} ms</td>
                    <td className="max-w-xs truncate text-xs">{row.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
