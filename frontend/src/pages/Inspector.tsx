// app/app/inspector/page.tsx
// Inference Inspector — observed source is the truth.
"use client";
import * as React from "react";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { InferenceBadge, ModeBadge } from "@/src/components/ui/InferenceBadge";
import { Link, useSearchParams } from "react-router-dom";
import { AuditStore } from "@/src/features/audit";
import { runInferenceRequest } from "@/src/inference/gateway";
import { scanText } from "@/src/privacy/scanner";
import { explainSource } from "@/src/inference/observed";
import { aggregateMetrics } from "@/src/features/metrics";
import { shortId } from "@/src/domain/ids";
import type { Run, InferenceSource, InferenceModeId, AuditEvent } from "@/src/domain/types";
import { buildTrace } from "@/src/features/requestPipeline";
import { createRequestId } from "@/src/features/inferenceOrchestrator";
import { probeCapability } from "@/src/inference/capability";
import type { CapabilityStatus } from "@/src/domain/types";
import { ExperimentSessionStore, type ExperimentSession } from "@/src/storage/indexeddb";

export default function InspectorPage() {
  const [searchParams] = useSearchParams();
  const linkedRequest = searchParams.get("request");
  const [runs, setRuns] = React.useState<Run[]>([]);
  const [filter, setFilter] = React.useState(linkedRequest ?? "all");
  const [caps, setCaps] = React.useState<CapabilityStatus>({ status: "checking" });
  const [selected, setSelected] = React.useState<Run | null>(null);
  const [events, setEvents] = React.useState<AuditEvent[]>([]);
  const [sessions, setSessions] = React.useState<ExperimentSession[]>([]);
  const [search, setSearch] = React.useState("");
  const [sortKey, setSortKey] = React.useState<"createdAt" | "latencyMs" | "status">("createdAt");
  const [showAnalytics, setShowAnalytics] = React.useState(false);
  const [compareIds, setCompareIds] = React.useState<Set<string>>(new Set());
  const [showCompare, setShowCompare] = React.useState(false);
  const [labText, setLabText] = React.useState("Explain in one sentence why local inference protects privacy.");
  const [labDeclared, setLabDeclared] = React.useState(false);
  const [labRows, setLabRows] = React.useState<Array<{ mode: InferenceModeId; source: string; ms: number; ok: boolean; detail: string }>>([]);
  const [labBusy, setLabBusy] = React.useState(false);

  React.useEffect(() => {
    AuditStore.list().then(setRuns).catch(() => setRuns([]));
    import("@/src/features/audit").then(({ EventAuditStore }) => {
      EventAuditStore.list().then(setEvents).catch(() => undefined);
    });
    probeCapability().then(setCaps).catch(() => undefined);
    ExperimentSessionStore.list().then(setSessions).catch(() => undefined);
  }, []);

  const metrics = aggregateMetrics(runs);
  const total = runs.length;
  const succeeded = runs.filter((r) => r.status === "succeeded" || r.status === "completed").length;
  const failed = runs.filter((r) => r.status === "failed" || r.status === "untrusted").length;
  const blocked = runs.filter((r) => r.status === "blocked").length;
  const fallbackCount = runs.filter((r) =>
    (r.requestedMode === "prefer_on_device" && r.observedSource === "IN_CLOUD") ||
    (r.requestedMode === "prefer_in_cloud" && r.observedSource === "ON_DEVICE"),
  ).length;
  const latencies = runs.map((r) => r.latencyMs ?? r.durationMs).filter((n): n is number => typeof n === "number");
  const avgLatency = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null;
  const successRate = total ? Math.round((succeeded / total) * 100) : 0;

  const filtered = runs
    .filter((r) => {
      if (filter === "all") return true;
      if (filter.startsWith("req_")) return r.requestId === filter;
      if (filter === "blocked") return r.status === "blocked";
      if (filter === "failed") return r.status === "failed" || r.status === "untrusted";
      return r.observedSource === filter || r.requestedMode === filter;
    })
    .filter((r) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (r.requestId ?? "").toLowerCase().includes(q) ||
        (r.task ?? "").toLowerCase().includes(q) ||
        (r.model ?? r.modelConfig ?? "").toLowerCase().includes(q) ||
        (r.observedSource ?? "").toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (sortKey === "latencyMs") return (b.latencyMs ?? b.durationMs ?? 0) - (a.latencyMs ?? a.durationMs ?? 0);
      if (sortKey === "status") return a.status.localeCompare(b.status);
      return b.createdAt - a.createdAt;
    });

  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Inference Inspector</h1>
          <p className="mt-1 text-sm text-slate-500">Verify what actually happened. Observed source is the truth, not the requested mode.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={caps.status === "supported" ? "green" : "amber"}>Local: {caps.status}</Badge>
          <Badge tone={caps.appCheck === "token_ok" ? "green" : "amber"}>App Check: {caps.appCheck ?? "unknown"}</Badge>
        </div>
      </div>

      <p className="rounded-lg border border-slate-200 p-2 text-xs text-slate-500 dark:border-slate-700">
        Transparency note: this is application-level execution evidence read from the SDK response. It is not cryptographic attestation.
      </p>

      {/* Overview metrics */}
      {total === 0 ? (
        <Card>
          <div className="py-8 text-center">
            <p className="text-lg font-medium text-slate-600 dark:text-slate-300">No executions recorded yet</p>
            <p className="mt-1 text-sm text-slate-500">Run an experiment in the Playground to see execution evidence here.</p>
            <Link to="/app/playground" className="mt-3 inline-block">
              <Button size="sm">Open Playground</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card><div className="text-xs text-slate-500">Total attempts</div><div className="text-2xl font-bold">{total}</div></Card>
          <Card><div className="text-xs text-slate-500">Successful</div><div className="text-2xl font-bold text-green-600">{succeeded}</div><p className="text-xs text-slate-500">{successRate}% success rate</p></Card>
          <Card><div className="text-xs text-slate-500">On-device</div><div className="text-2xl font-bold text-teal-600">{metrics.observedLocal}</div><p className="text-xs text-slate-500">{pct(metrics.observedLocal)}% of runs</p></Card>
          <Card><div className="text-xs text-slate-500">Cloud</div><div className="text-2xl font-bold text-blue-600">{metrics.observedCloud}</div><p className="text-xs text-slate-500">{pct(metrics.observedCloud)}% of runs</p></Card>
          <Card><div className="text-xs text-slate-500">Unknown / untrusted</div><div className="text-2xl font-bold text-amber-600">{metrics.observedUnknown + failed}</div></Card>
          <Card><div className="text-xs text-slate-500">Blocked transmissions</div><div className="text-2xl font-bold text-red-600">{blocked}</div></Card>
          <Card><div className="text-xs text-slate-500">Fallback events</div><div className="text-2xl font-bold text-amber-600">{fallbackCount}</div></Card>
          <Card><div className="text-xs text-slate-500">Avg duration</div><div className="text-2xl font-bold">{avgLatency ?? "—"}<span className="text-sm font-normal"> ms</span></div></Card>
        </div>
      )}

      {/* Analytics toggle */}
      {total > 0 && (
        <Card>
          <button type="button" onClick={() => setShowAnalytics(!showAnalytics)} className="flex w-full items-center justify-between text-left">
            <h2 className="font-semibold">Performance analytics</h2>
            <span className="text-xs text-slate-500">{showAnalytics ? "Hide" : "Show"}</span>
          </button>
          {showAnalytics && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <div className="text-xs text-slate-500 mb-2">Source distribution</div>
                <svg viewBox="0 0 200 80" className="w-full" role="img" aria-label="Source distribution chart">
                  {(() => {
                    const max = Math.max(metrics.observedLocal, metrics.observedCloud, metrics.observedUnknown, 1);
                    const barW = 50;
                    const bars = [
                      { label: "On-device", value: metrics.observedLocal, color: "#14b8a6", x: 10 },
                      { label: "Cloud", value: metrics.observedCloud, color: "#3b82f6", x: 70 },
                      { label: "Unknown", value: metrics.observedUnknown, color: "#f59e0b", x: 130 },
                    ];
                    return bars.map((b) => (
                      <g key={b.label}>
                        <rect x={b.x} y={80 - (b.value / max) * 60} width={barW} height={(b.value / max) * 60} fill={b.color} rx={4} />
                        <text x={b.x + barW / 2} y={78} textAnchor="middle" fontSize={8} fill="currentColor">{b.label}</text>
                        <text x={b.x + barW / 2} y={80 - (b.value / max) * 60 - 3} textAnchor="middle" fontSize={9} fill="currentColor" fontWeight="bold">{b.value}</text>
                      </g>
                    ));
                  })()}
                </svg>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <div className="text-xs text-slate-500 mb-2">Success / failure</div>
                <svg viewBox="0 0 200 80" className="w-full" role="img" aria-label="Success failure chart">
                  {(() => {
                    const max = Math.max(succeeded, failed, blocked, 1);
                    const barW = 50;
                    const bars = [
                      { label: "Succeeded", value: succeeded, color: "#22c55e", x: 10 },
                      { label: "Failed", value: failed, color: "#ef4444", x: 70 },
                      { label: "Blocked", value: blocked, color: "#f59e0b", x: 130 },
                    ];
                    return bars.map((b) => (
                      <g key={b.label}>
                        <rect x={b.x} y={80 - (b.value / max) * 60} width={barW} height={(b.value / max) * 60} fill={b.color} rx={4} />
                        <text x={b.x + barW / 2} y={78} textAnchor="middle" fontSize={8} fill="currentColor">{b.label}</text>
                        <text x={b.x + barW / 2} y={80 - (b.value / max) * 60 - 3} textAnchor="middle" fontSize={9} fill="currentColor" fontWeight="bold">{b.value}</text>
                      </g>
                    ));
                  })()}
                </svg>
                <div className="mt-1 text-xs text-slate-500">{fallbackCount} fallback(s) observed</div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <div className="text-xs text-slate-500 mb-2">Mode usage</div>
                <svg viewBox="0 0 200 80" className="w-full" role="img" aria-label="Mode usage chart">
                  {(() => {
                    const modes = ["only_on_device", "prefer_on_device", "prefer_in_cloud", "only_in_cloud"];
                    const counts = modes.map((m) => runs.filter((r) => r.requestedMode === m).length);
                    const max = Math.max(...counts, 1);
                    const barW = 40;
                    return modes.map((m, i) => {
                      const x = 5 + i * 48;
                      const h = (counts[i] / max) * 60;
                      return (
                        <g key={m}>
                          <rect x={x} y={80 - h} width={barW} height={h} fill="#6366f1" rx={4} />
                          <text x={x + barW / 2} y={78} textAnchor="middle" fontSize={7} fill="currentColor">{m.split("_")[0]}</text>
                          <text x={x + barW / 2} y={80 - h - 3} textAnchor="middle" fontSize={9} fill="currentColor" fontWeight="bold">{counts[i]}</text>
                        </g>
                      );
                    });
                  })()}
                </svg>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Filters and search */}
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search runs…"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800" aria-label="Search runs" />
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800" aria-label="Filter runs">
          <option value="all">All runs</option>
          <option value="ON_DEVICE">Observed ON_DEVICE</option>
          <option value="IN_CLOUD">Observed IN_CLOUD</option>
          <option value="untrusted">Untrusted</option>
          <option value="blocked">Blocked</option>
          <option value="failed">Failed</option>
        </select>
        <select value={sortKey} onChange={(e) => setSortKey(e.target.value as typeof sortKey)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800" aria-label="Sort runs">
          <option value="createdAt">Newest first</option>
          <option value="latencyMs">Slowest first</option>
          <option value="status">By status</option>
        </select>
        <button type="button" onClick={() => { AuditStore.list().then(setRuns); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800">Refresh</button>
        {compareIds.size >= 2 && (
          <Button size="sm" onClick={() => setShowCompare(true)}>Compare {compareIds.size} runs</Button>
        )}
      </div>

      {/* Execution history table */}
      <Card className="overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500">No runs match the current filter.</p>
        ) : (
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-2 w-8"></th><th className="py-2">Time</th><th>Request</th><th>Task</th><th>Requested mode</th><th>Observed source</th><th>Model</th><th>Status</th><th>Latency</th><th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="py-2"><input type="checkbox" checked={compareIds.has(r.id)} onChange={(e) => {
                    setCompareIds((prev) => {
                      const next = new Set(prev);
                      if (e.target.checked) next.add(r.id); else next.delete(r.id);
                      return next;
                    });
                  }} aria-label={`Compare ${r.id}`} /></td>
                  <td className="py-2 text-xs">{new Date(r.createdAt).toLocaleTimeString()}</td>
                  <td className="font-mono text-[11px]">{r.requestId ? r.requestId.slice(0, 14) : "—"}</td>
                  <td>{r.task ?? "—"}</td>
                  <td><ModeBadge mode={r.requestedMode} /></td>
                  <td>
                    <InferenceBadge source={(r.observedSource ?? "UNKNOWN") as InferenceSource} />
                    {((r.requestedMode === "prefer_on_device" && r.observedSource === "IN_CLOUD") || (r.requestedMode === "prefer_in_cloud" && r.observedSource === "ON_DEVICE")) && (
                      <span className="ml-1 text-xs text-amber-700">fallback</span>
                    )}
                  </td>
                  <td className="font-mono text-xs">{r.model ?? r.modelConfig ?? "sdk-default"}</td>
                  <td>
                    <Badge tone={r.status === "succeeded" || r.status === "completed" ? "green" : r.status === "untrusted" ? "red" : r.status === "blocked" ? "amber" : "slate"}>{r.status}</Badge>
                  </td>
                  <td>{r.latencyMs ?? r.durationMs ?? "—"} ms</td>
                  <td>
                    <Button size="sm" variant="ghost" onClick={() => setSelected(r)}>Details</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {/* Detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true" aria-labelledby="run-detail-title">
          <div className="h-full w-full max-w-lg overflow-auto bg-white p-5 shadow-xl dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 id="run-detail-title" className="text-lg font-semibold">Execution details</h2>
              <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>Close</Button>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <div><dt className="text-slate-500">Run ID</dt><dd className="font-mono text-xs">{shortId(selected.id, 16)}</dd></div>
              <div><dt className="text-slate-500">Request ID</dt><dd className="font-mono text-xs">{selected.requestId ?? "—"}</dd></div>
              <div><dt className="text-slate-500">Timestamp</dt><dd>{new Date(selected.createdAt).toLocaleString()}</dd></div>
              <div><dt className="text-slate-500">Status</dt><dd>{selected.status}</dd></div>
              <div><dt className="text-slate-500">Privacy policy</dt><dd>{selected.privacyPolicy ?? selected.policy}</dd></div>
              <div><dt className="text-slate-500">Findings / redactions</dt><dd>{selected.findingsCount ?? "—"} / {selected.redactionCount ?? "—"}</dd></div>
              <div><dt className="text-slate-500">Requested mode</dt><dd><ModeBadge mode={selected.requestedMode} /></dd></div>
              <div><dt className="text-slate-500">Observed source</dt><dd><InferenceBadge source={(selected.observedSource ?? "UNKNOWN") as InferenceSource} /></dd></div>
              <div><dt className="text-slate-500">Fallback</dt><dd>{selected.fallback ? "Yes" : "No"}</dd></div>
              <div><dt className="text-slate-500">Model</dt><dd className="font-mono text-xs">{selected.model ?? selected.modelConfig ?? "sdk-default"}</dd></div>
              <div><dt className="text-slate-500">Latency</dt><dd>{selected.latencyMs ?? selected.durationMs ?? "—"} ms</dd></div>
              <div><dt className="text-slate-500">Input / output chars</dt><dd>{selected.inputChars ?? "—"} / {selected.outputChars ?? "—"}</dd></div>
              <div><dt className="text-slate-500">Payload hash</dt><dd className="font-mono text-xs">{shortId(selected.payloadHash, 12)}</dd></div>
              <div><dt className="text-slate-500">Error code</dt><dd>{selected.errorCode ?? "—"}</dd></div>
            </dl>
            <div className="mt-4 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
              <h3 className="font-medium">Why this source?</h3>
              <p className="mt-1 text-slate-600 dark:text-slate-300">{explainSource((selected.observedSource ?? "UNKNOWN") as InferenceSource, selected.requestedMode ?? "unknown")}</p>
            </div>
            <div className="mt-4 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
              <h3 className="font-medium">Execution timeline</h3>
              <ol className="mt-2 space-y-2 border-l border-slate-300 pl-3 dark:border-slate-600">
                {buildTrace(selected, events).map((step, index) => (
                  <li key={`${step.stage}-${index}`} className="relative text-xs">
                    <span className="absolute -left-[17px] top-1 h-2 w-2 rounded-full bg-teal-500" aria-hidden="true" />
                    <div className="font-medium">{step.label}</div>
                    <div className="text-slate-500">{step.detail}</div>
                    <time className="text-slate-400">{new Date(step.at).toLocaleTimeString()}</time>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* Hybrid Inference Lab */}
      <Card>
        <h2 className="font-semibold">Hybrid Inference Lab</h2>
        <p className="mt-1 text-xs text-slate-500">Compare the four Firebase AI Logic modes on non-sensitive text. The observed source comes from the SDK response.</p>
        <textarea value={labText} onChange={(e) => { setLabText(e.target.value); setLabRows([]); }} rows={2} aria-label="Lab prompt"
          className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800" autoComplete="off" spellCheck={false} />
        <label className="mt-2 flex items-center gap-2 text-xs">
          <input type="checkbox" checked={labDeclared} onChange={(e) => setLabDeclared(e.target.checked)} />
          This text is not confidential
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          {(["only_on_device", "prefer_on_device", "prefer_in_cloud", "only_in_cloud"] as InferenceModeId[]).map((mode) => (
            <Button key={mode} size="sm" variant="secondary" disabled={labBusy || !labDeclared || scanText(labText).some((f) => f.severity === "high" || f.severity === "critical")}
              onClick={async () => {
                setLabBusy(true);
                const requestId = createRequestId();
                try {
                  const result = await runInferenceRequest({ requestId, mode, task: "summarize", text: labText, sensitivity: labDeclared ? "non_sensitive" : "raw_sensitive", policy: "sanitized_hybrid", declaredNonSensitive: labDeclared, findingsCount: scanText(labText).length, caps });
                  if (!result.ok) { setLabRows((prev) => [...prev, { mode, source: "UNKNOWN" as InferenceSource, ms: 0, ok: false, detail: result.error.message }]); }
                  else { setLabRows((prev) => [...prev, { mode, source: result.value.observedSource, ms: result.value.latencyMs, ok: true, detail: result.value.text.slice(0, 200) }]); }
                } catch (e) { setLabRows((prev) => [...prev, { mode, source: "UNKNOWN" as InferenceSource, ms: 0, ok: false, detail: e instanceof Error ? e.message : "error" }]); }
                setLabBusy(false);
              }}>
              {mode}
            </Button>
          ))}
        </div>
        {labRows.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[500px] text-sm">
              <thead><tr className="text-left text-slate-500"><th className="py-2">Mode</th><th>Observed source</th><th>Latency</th><th>Result</th></tr></thead>
              <tbody>
                {labRows.map((row, i) => (
                  <tr key={i} className="border-t border-slate-200 dark:border-slate-700">
                    <td className="py-2"><Badge tone="slate">{row.mode}</Badge></td>
                    <td><InferenceBadge source={row.source as InferenceSource} /></td>
                    <td>{row.ms} ms</td>
                    <td className="max-w-xs text-xs">{row.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Comparison panel */}
      {showCompare && compareIds.size >= 2 && (
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Run comparison</h2>
            <Button size="sm" variant="ghost" onClick={() => setShowCompare(false)}>Close</Button>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead><tr className="text-left text-slate-500"><th className="py-2">Field</th>{Array.from(compareIds).map((id) => {
                const r = runs.find((x) => x.id === id);
                return <th key={id} className="py-2">{r ? shortId(r.id, 10) : id}</th>;
              })}</tr></thead>
              <tbody>
                {["Requested mode", "Observed source", "Status", "Latency", "Model", "Fallback", "Timestamp"].map((field) => (
                  <tr key={field} className="border-t border-slate-200 dark:border-slate-700">
                    <td className="py-2 font-medium text-slate-500">{field}</td>
                    {Array.from(compareIds).map((id) => {
                      const r = runs.find((x) => x.id === id);
                      if (!r) return <td key={id}>—</td>;
                      let val = "—";
                      if (field === "Requested mode") val = r.requestedMode ?? "—";
                      else if (field === "Observed source") val = r.observedSource ?? "UNKNOWN";
                      else if (field === "Status") val = r.status;
                      else if (field === "Latency") val = `${r.latencyMs ?? r.durationMs ?? "—"} ms`;
                      else if (field === "Model") val = r.model ?? r.modelConfig ?? "sdk-default";
                      else if (field === "Fallback") val = r.fallback ? "Yes" : "No";
                      else if (field === "Timestamp") val = new Date(r.createdAt).toLocaleTimeString();
                      return <td key={id} className="py-2 text-xs">{val}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-500">Compare compatible executions. Latency and source differences reflect real SDK behavior.</p>
        </Card>
      )}

      {/* Blocked transmissions */}
      {runs.filter((r) => r.status === "blocked").length > 0 && (
        <Card>
          <h2 className="font-semibold">Blocked transmissions</h2>
          <p className="mt-1 text-xs text-slate-500">Firewall-blocked operations are separate from executed inference.</p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[500px] text-sm">
              <thead><tr className="text-left text-slate-500"><th className="py-2">Time</th><th>Reason</th><th>Policy</th><th>Destination</th></tr></thead>
              <tbody>
                {runs.filter((r) => r.status === "blocked").map((r) => (
                  <tr key={r.id} className="border-t border-slate-200 dark:border-slate-700">
                    <td className="py-2 text-xs">{new Date(r.createdAt).toLocaleString()}</td>
                    <td className="text-xs">{r.errorCode ?? "policy"}</td>
                    <td className="text-xs">{r.privacyPolicy ?? r.policy}</td>
                    <td className="text-xs">{r.requestedMode ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Experiment sessions */}
      {sessions.length > 0 && (
        <Card>
          <h2 className="font-semibold">Experiment sessions</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {sessions.slice(0, 10).map((s) => (
              <li key={s.id} className="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs">{s.id}</span>
                  <span className="text-xs text-slate-500">{new Date(s.createdAt).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{s.prompt}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {s.runs.map((r) => (
                    <Badge key={r.mode} tone={r.status === "succeeded" ? "green" : "red"}>
                      {r.mode.split("_")[0]}: {r.observedSource} {r.latencyMs}ms
                    </Badge>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}