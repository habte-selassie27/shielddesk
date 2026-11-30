// app/app/benchmark/page.tsx
"use client";
import * as React from "react";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { computeBenchmark, type BenchmarkResult } from "@/src/features/benchmark";
import { AuditStore } from "@/src/features/audit";

function RealLatencyTable() {
  const [rows, setRows] = React.useState<Array<{ label: string; n: number; median: number | null }>>([]);
  React.useEffect(() => {
    void AuditStore.list().then((runs) => {
      const groups = new Map<string, number[]>();
      for (const run of runs) {
        const ms = run.latencyMs ?? run.durationMs;
        if (typeof ms !== "number" || !run.observedSource) continue;
        const list = groups.get(run.observedSource) ?? [];
        list.push(ms);
        groups.set(run.observedSource, list);
      }
      setRows(["ON_DEVICE", "IN_CLOUD"].map((label) => {
        const values = (groups.get(label) ?? []).sort((a, b) => a - b);
        const mid = Math.floor(values.length / 2);
        const median = values.length === 0 ? null
          : values.length % 2 ? values[mid] : Math.round((values[mid - 1] + values[mid]) / 2);
        return { label, n: values.length, median };
      }));
    });
  }, []);
  return (
    <table className="mt-2 w-full text-sm">
      <thead><tr className="text-left text-slate-500"><th>Observed source</th><th>Runs</th><th>Median latency</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className="border-t border-slate-200 dark:border-slate-700">
            <td className="py-1">{r.label}</td><td>{r.n}</td><td>{r.median === null ? "—" : `${r.median} ms`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function BenchmarkPage() {
  const [result, setResult] = React.useState<BenchmarkResult | null>(null);

  React.useEffect(() => {
    setResult(computeBenchmark());
  }, []);

  const exportResults = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "benchmark-results.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (!result) return <div className="p-6" role="status">Computing detector metrics…</div>;

  const pct = (n: number) => `${Math.round(n * 100)}%`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Benchmark</h1>
          <p className="text-sm text-slate-500">Computed live from a deterministic synthetic corpus — no fabricated scores.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={exportResults}>Export results JSON</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card><div className="text-xs text-slate-500">Documents</div><div className="text-2xl font-bold">{result.corpusSize}</div></Card>
        <Card><div className="text-xs text-slate-500">Labeled entities</div><div className="text-2xl font-bold">{result.totalEntities}</div></Card>
        <Card><div className="text-xs text-slate-500">Leak rate</div><div className="text-2xl font-bold">{pct(result.leakRate)}</div><p className="text-xs text-slate-500">{result.leakCount} ground-truth values survived redaction</p></Card>
      </div>

      <Card className="overflow-x-auto">
        <h2 className="font-semibold">Detector precision / recall</h2>
        <table className="mt-2 w-full min-w-[580px] text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-2">Type</th><th>Ground truth</th><th>Detected</th><th>Precision</th><th>Recall</th><th>F1</th></tr></thead>
          <tbody>
            {result.metrics.map((m) => (
              <tr key={m.type} className="border-t border-slate-200 dark:border-slate-700">
                <td className="py-2"><Badge tone={m.type === "secret" || m.type === "card" || m.type === "iban" ? "red" : "slate"}>{m.type}</Badge></td>
                <td>{m.groundTruth}</td><td>{m.detected}</td><td>{pct(m.precision)}</td><td>{pct(m.recall)}</td><td>{pct(m.f1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-slate-500">{result.method}</p>
      </Card>

      <Card>
        <h2 className="font-semibold">Failure cases (shown honestly)</h2>
        {result.failures.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No misses in this corpus. This does not guarantee perfect detection. Hard negative terms are deliberately not flagged; misses are shown when a ground-truth entity overlaps no detector at IoU ≥ 0.5.</p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm">
            {result.failures.map((failure, index) => (
              <li key={`${failure.docId}-${index}`} className="rounded-lg border border-amber-200 p-2 dark:border-amber-900">
                <span className="font-mono text-xs">{failure.docId}</span> · {failure.type} · {failure.masked}
                <p className="text-xs text-slate-500">{failure.reason}</p>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-500 small">
          {result.corpusSize} deterministic synthetic docs; each failure entry
          appears only if a ground-truth span had zero IoU ≥ 0.5 overlap with
          any detector output. Limits: up to 10 failures stored; corpus may
          contain more.
        </p>
      </Card>

      <Card>
        <h2 className="font-semibold">Local vs cloud latency (your runs)</h2>
        <RealLatencyTable />
        <p className="mt-2 text-xs text-slate-500">
          Real session measurements from recorded runs only. A mode with no observed executions shows "—"; it is never filled with an estimate.
        </p>
      </Card>

      <Card>
        <h2 className="font-semibold">Limitations</h2>
        <p className="mt-2 text-sm text-slate-500">
          Detectors use rules, not a model verdict. Names and contextual secrets are heuristic. Placeholders preserve document structure. Local AI suggestions, when available, must be verified against the source text before they become findings.
        </p>
      </Card>
    </div>
  );
}
