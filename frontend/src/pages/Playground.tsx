// app/app/playground/page.tsx
// Hybrid AI Lab — experiment with real Firebase AI Logic inference modes.
"use client";
import * as React from "react";
import { Link } from "react-router-dom";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { InferenceBadge } from "@/src/components/ui/InferenceBadge";
import { runInferenceRequest } from "@/src/inference/gateway";
import { scanText } from "@/src/privacy/scanner";
import { probeCapability } from "@/src/inference/capability";
import { getConfig } from "@/src/inference/config";
import { createRequestId, firewallPreflight } from "@/src/features/inferenceOrchestrator";
import { shortId } from "@/src/domain/ids";
import { ExperimentSessionStore, type ExperimentSession } from "@/src/storage/indexeddb";
import type { CapabilityStatus, InferenceModeId, InferenceSource } from "@/src/domain/types";

const MODES: { id: InferenceModeId; label: string; description: string; privacy: string; icon: string }[] = [
  { id: "only_on_device", label: "Only on-device", description: "Run exclusively on the local device. No cloud fallback.", privacy: "No data leaves the device.", icon: "🔒" },
  { id: "prefer_on_device", label: "Prefer on-device", description: "Prefer local execution; may fall back to cloud if unavailable.", privacy: "Fallback disclosed and policy-approved.", icon: "⚡" },
  { id: "prefer_in_cloud", label: "Prefer in cloud", description: "Prefer cloud execution using permitted content.", privacy: "Cloud transmission subject to Privacy Firewall.", icon: "☁" },
  { id: "only_in_cloud", label: "Only in cloud", description: "Execute exclusively in the cloud. No local fallback.", privacy: "Requires an approved cloud payload.", icon: "🌐" },
];

const TEMPLATES = [
  { label: "Hybrid inference basics", text: "Explain in one sentence why hybrid inference can improve privacy." },
  { label: "Summarize (non-sensitive)", text: "Summarize the following in two sentences: The quick brown fox jumps over the lazy dog. This is a test of basic summarization capability." },
  { label: "Compare local vs cloud", text: "What are three differences between running AI on-device versus in the cloud?" },
  { label: "Privacy advantages", text: "Explain the privacy advantages of processing data locally before sending anything to the cloud." },
];

interface RunRow {
  mode: InferenceModeId;
  source: InferenceSource;
  latencyMs: number;
  text: string;
  requestId?: string;
  fallback?: boolean;
  error?: string;
  status: "running" | "succeeded" | "failed" | "untrusted" | "blocked" | "unavailable";
}

export default function Playground() {
  const [text, setText] = React.useState(TEMPLATES[0].text);
  const [declaredSafe, setDeclaredSafe] = React.useState(false);
  const [blockReason, setBlockReason] = React.useState<string | null>(null);
  const [runs, setRuns] = React.useState<RunRow[]>([]);
  const [status, setStatus] = React.useState<"idle" | "running">("idle");
  const [caps, setCaps] = React.useState<CapabilityStatus>({ status: "checking" });
  const [selectedMode, setSelectedMode] = React.useState<InferenceModeId>("only_on_device");
  const [sessions, setSessions] = React.useState<ExperimentSession[]>([]);

  React.useEffect(() => {
    probeCapability().then(setCaps);
    ExperimentSessionStore.list().then(setSessions);
  }, []);

  const liveFindings = React.useMemo(() => scanText(text), [text]);
  const risky = liveFindings.some((f) => f.severity === "high" || f.severity === "critical");
  const charCount = text.length;

  const reasonFor = (mode: InferenceModeId): string | null => {
    if (!declaredSafe) return "Confirm the text is not confidential first.";
    if (risky) return "High/critical findings detected. Use sanitized text instead.";
    if (getConfig().killCloudRuns && mode !== "only_on_device") return "Cloud runs paused by kill switch.";
    if (mode === "only_on_device" && caps.status !== "supported") return "On-device model unavailable here.";
    return null;
  };

  const guard = (): boolean => {
    const preflight = firewallPreflight({ text, policy: "sanitized_hybrid", declaredNonSensitive: declaredSafe });
    setBlockReason(preflight.allowed ? null : `Blocked: ${preflight.reason}`);
    return preflight.allowed;
  };

  const runOne = async (mode: InferenceModeId): Promise<RunRow> => {
    const requestId = createRequestId();
    const startedAt = performance.now();
    const result = await runInferenceRequest({
      requestId, mode, task: "summarize", text,
      sensitivity: declaredSafe ? "non_sensitive" : "raw_sensitive",
      policy: "sanitized_hybrid", declaredNonSensitive: declaredSafe,
      findingsCount: liveFindings.length, caps,
    });
    // Failed runs still consumed real wall time (a timeout burned the full budget).
    // Never report 0 ms for that — it would be a fabricated number (INV-30/31).
    const elapsedMs = Math.round(performance.now() - startedAt);
    if (!result.ok) {
      return { mode, source: "UNKNOWN", latencyMs: elapsedMs, text: "", requestId, error: result.error.message, status: "failed" };
    }
    const fallback = result.value.fallback ?? false;
    return {
      mode, source: result.value.observedSource, latencyMs: result.value.latencyMs,
      text: result.value.text, requestId, fallback,
      status: (result.value.observedSource === "UNKNOWN" ? "untrusted" : "succeeded") as RunRow["status"],
    };
  };

  const runMode = async (mode: InferenceModeId) => {
    if (!guard()) return;
    setStatus("running");
    setRuns((prev) => [...prev.filter((r) => r.mode !== mode), { mode, source: "UNKNOWN", latencyMs: 0, text: "", error: "Running…", status: "running" }]);
    const row = await runOne(mode);
    setRuns((prev) => [...prev.filter((r) => r.mode !== mode), row]);
    setStatus("idle");
  };

  const runAll = async () => {
    if (!guard()) return;
    setStatus("running");
    setRuns([]);
    const newRuns: RunRow[] = [];
    for (const mode of MODES) {
      const row = await runOne(mode.id);
      newRuns.push(row);
      setRuns([...newRuns]);
    }
    // Save experiment session
    const session: ExperimentSession = {
      id: `exp_${Date.now()}`,
      createdAt: Date.now(),
      prompt: text,
      promptLabel: text.slice(0, 60),
      privacyFindings: liveFindings.length,
      redactionCount: 0,
      privacyDecision: declaredSafe ? "non-sensitive declared" : "raw",
      runs: newRuns
        // `runOne` never returns "running" (that state only exists while a call
        // is in flight), but the union allows it — narrow before persisting.
        .filter((r): r is RunRow & { status: Exclude<RunRow["status"], "running"> } => r.status !== "running")
        .map((r) => ({
          mode: r.mode, observedSource: r.source, latencyMs: r.latencyMs,
          text: r.text, requestId: r.requestId, fallback: r.fallback ?? false,
          error: r.error, status: r.status,
        })),
      completedAt: Date.now(),
    };
    await ExperimentSessionStore.put(session);
    setSessions((prev) => [session, ...prev]);
    setStatus("idle");
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Hybrid Playground</h1>
          <p className="mt-1 text-sm text-slate-500">Experiment with real Firebase AI Logic inference modes. Compare actual observed sources and performance.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={caps.status === "supported" ? "green" : "amber"}>Local: {caps.status}</Badge>
          <Badge tone={caps.appCheck === "token_ok" ? "green" : "amber"}>App Check: {caps.appCheck ?? "unknown"}</Badge>
        </div>
      </div>

      {/* Prompt workspace */}
      <Card>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Prompt</h2>
          <span className="text-xs text-slate-500">{charCount} chars</span>
        </div>
        <textarea
          value={text}
          onChange={(e) => { setText(e.target.value); setRuns([]); }}
          rows={4}
          className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono dark:border-slate-600 dark:bg-slate-800"
          autoComplete="off" spellCheck={false} placeholder="Enter a non-sensitive prompt…"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          {TEMPLATES.map((t) => (
            <button key={t.label} type="button" onClick={() => { setText(t.text); setRuns([]); }}
              className="rounded-full border border-slate-300 px-3 py-1 text-xs hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800">
              {t.label}
            </button>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={declaredSafe} onChange={(e) => setDeclaredSafe(e.target.checked)} />
          This text is not confidential (required)
        </label>
        <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
          <span>Live scan: {liveFindings.length} finding(s){risky ? " — risky" : ""}</span>
          {risky && <span className="text-red-600">High/critical findings detected</span>}
        </div>
        {blockReason && <p className="mt-2 text-sm text-red-700 dark:text-red-300" role="alert">{blockReason}</p>}
      </Card>

      {/* Privacy inspection summary */}
      <Card>
        <h2 className="font-semibold">Privacy inspection</h2>
        <div className="mt-2 grid gap-2 text-sm sm:grid-cols-4">
          <div><span className="text-slate-500">Status:</span> {declaredSafe ? (risky ? "Risky" : "Clear") : "Not declared"}</div>
          <div><span className="text-slate-500">Findings:</span> {liveFindings.length}</div>
          <div><span className="text-slate-500">Policy:</span> Sanitized hybrid</div>
          <div><span className="text-slate-500">Transmission:</span> {declaredSafe && !risky ? "Allowed (non-sensitive)" : "Blocked until safe"}</div>
        </div>
      </Card>

      {/* Mode selector cards */}
      <div className="grid gap-3 sm:grid-cols-2">
        {MODES.map((m) => {
          const reason = reasonFor(m.id);
          const selected = selectedMode === m.id;
          return (
            <button key={m.id} type="button" onClick={() => setSelectedMode(m.id)}
              className={`rounded-xl border p-4 text-left transition ${selected ? "border-teal-500 bg-teal-50 dark:bg-teal-900/20" : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"} ${reason ? "opacity-60" : ""}`}>
              <div className="flex items-center gap-2">
                <span>{m.icon}</span>
                <span className="font-semibold">{m.label}</span>
                {selected && <Badge tone="teal">Selected</Badge>}
              </div>
              <p className="mt-1 text-xs text-slate-500">{m.description}</p>
              <p className="mt-1 text-xs text-slate-400">{m.privacy}</p>
              {reason && <p className="mt-1 text-xs text-amber-600">{reason}</p>}
            </button>
          );
        })}
      </div>

      {/* Execution controls */}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => runMode(selectedMode)} disabled={status === "running" || reasonFor(selectedMode) !== null}>
          {status === "running" ? "Running…" : `Run ${selectedMode.replaceAll("_", " ")}`}
        </Button>
        <Button size="sm" variant="secondary" onClick={runAll} disabled={status === "running" || !declaredSafe || risky}>
          {status === "running" ? "Running…" : "Compare all four modes"}
        </Button>
        {runs.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => { setRuns([]); }}>Clear</Button>
        )}
      </div>

      {/* Results */}
      {runs.length > 0 && (
        <Card className="overflow-x-auto">
          <h2 className="font-semibold">Results</h2>
          <table className="mt-2 w-full min-w-[620px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Mode</th><th>Observed source</th><th>Latency</th><th>Output</th><th>Inspector</th></tr></thead>
            <tbody>
              {runs.map((row) => (
                <tr key={row.mode} className="border-t border-slate-200 align-top dark:border-slate-700">
                  <td className="py-2"><Badge tone="slate">{row.mode}</Badge></td>
                  <td>
                    <InferenceBadge source={row.source} />
                    {row.fallback && <span className="ml-1 text-xs text-amber-700">fallback</span>}
                  </td>
                  <td>{row.status === "running" ? "—" : `${row.latencyMs} ms`}</td>
                  <td className="max-w-sm whitespace-pre-wrap text-xs">{row.error ?? row.text.slice(0, 300)}</td>
                  <td>{row.requestId ? <Link className="text-xs text-teal-700 underline dark:text-teal-300" to={`/app/inspector?request=${row.requestId}`}>{shortId(row.requestId, 12)} →</Link> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Experiment sessions history */}
      {sessions.length > 0 && (
        <Card>
          <h2 className="font-semibold">Experiment history</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {sessions.slice(0, 5).map((s) => (
              <li key={s.id} className="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs">{s.id}</span>
                  <span className="text-xs text-slate-500">{new Date(s.createdAt).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{s.prompt}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {s.runs.map((r) => (
                    <Badge key={r.mode} tone={r.status === "succeeded" ? "green" : "red"}>{r.mode.split("_")[0]}: {r.observedSource}</Badge>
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