// app/app/playground/page.tsx
// Four real hybrid modes on NON-SENSITIVE text only. Requested vs observed is displayed.
"use client";
import * as React from "react";
import { Link } from "react-router-dom";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { InferenceBadge } from "@/src/components/ui/InferenceBadge";
import { executeInference } from "@/src/inference/adapter";
import { scanText } from "@/src/privacy/scanner";
import { probeCapability } from "@/src/inference/capability";
import { getConfig } from "@/src/inference/config";
import type { CapabilityStatus, InferenceModeId, InferenceSource } from "@/src/domain/types";

const MODES: { id: InferenceModeId; label: string; description: string }[] = [
  { id: "only_on_device", label: "Only on-device", description: "Never leaves the device; blocked if the model is unavailable." },
  { id: "prefer_on_device", label: "Prefer on-device", description: "May fall back to the cloud; fallback is shown." },
  { id: "prefer_in_cloud", label: "Prefer in cloud", description: "May fall back to the device; fallback is shown." },
  { id: "only_in_cloud", label: "Only in cloud", description: "Sends this text to the cloud. No local fallback." },
];

interface RunRow {
  mode: InferenceModeId;
  source: InferenceSource;
  latencyMs: number;
  text: string;
  error?: string;
}

export default function Playground() {
  const [text, setText] = React.useState("Explain in one sentence why hybrid inference can improve privacy.");
  const [declaredSafe, setDeclaredSafe] = React.useState(false);
  const [blockReason, setBlockReason] = React.useState<string | null>(null);
  const [runs, setRuns] = React.useState<RunRow[]>([]);
  const [status, setStatus] = React.useState<"idle" | "running">("idle");
  const [caps, setCaps] = React.useState<CapabilityStatus>({ status: "checking" });

  React.useEffect(() => {
    probeCapability().then(setCaps);
  }, []);

  const liveFindings = React.useMemo(() => scanText(text), [text]);
  const risky = liveFindings.some((f) => f.severity === "high" || f.severity === "critical");
  const reasonFor = (mode: InferenceModeId): string | null => {
    if (!declaredSafe) return "Confirm the text is not confidential first.";
    if (risky) return "High/critical findings detected. Use sanitized text instead.";
    if (getConfig().killCloudRuns && mode !== "only_on_device") return "Cloud runs are paused by the kill switch.";
    if (mode === "only_on_device" && caps.status !== "supported") return "On-device model is not available here.";
    return null;
  };

  const guard = (): boolean => {
    if (!declaredSafe) {
      setBlockReason("You must confirm that this text is not confidential.");
      return false;
    }
    const findings = scanText(text).filter((f) => f.severity === "high" || f.severity === "critical");
    if (findings.length > 0) {
      setBlockReason(`Blocked: ${findings.length} high/critical findings in this text. Use sanitized text instead.`);
      return false;
    }
    setBlockReason(null);
    return true;
  };

  const runOne = async (mode: InferenceModeId): Promise<RunRow> => {
    try {
      const result = await executeInference({ mode, prompt: text });
      return { mode, source: result.observedSource, latencyMs: result.latencyMs, text: result.text };
    } catch (error) {
      const code = error instanceof Error ? error.message : "unknown";
      const message =
        code === "unverified_source"
          ? "The SDK did not report a verifiable source; output discarded."
          : code === "not-configured"
            ? "Firebase is not configured in this browser."
            : "This mode could not run on this device. No fallback was attempted.";
      return { mode, source: "UNKNOWN", latencyMs: 0, text: "", error: message };
    }
  };

  const runMode = async (mode: InferenceModeId) => {
    if (!guard()) return;
    setStatus("running");
    setRuns((prev) => [...prev.filter((r) => r.mode !== mode), { mode, source: "UNKNOWN", latencyMs: 0, text: "", error: "Running…" }]);
    const row = await runOne(mode);
    setRuns((prev) => [...prev.filter((r) => r.mode !== mode), row]);
    setStatus("idle");
  };

  const runAll = async () => {
    if (!guard()) return;
    setStatus("running");
    setRuns([]);
    for (const mode of MODES) {
      const row = await runOne(mode.id);
      setRuns((prev) => [...prev, row]);
    }
    setStatus("idle");
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Hybrid Playground</h1>
      <p className="text-sm text-slate-500">
        Real Firebase AI Logic modes. Some modes can send text to the cloud. Do not paste confidential text.
      </p>

      <Card>
        <label htmlFor="playground-text" className="text-sm font-medium">Non-sensitive text</label>
        <textarea
          id="playground-text"
          value={text}
          onChange={(e) => { setText(e.target.value); setRuns([]); }}
          rows={3}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
          autoComplete="off"
          spellCheck={false}
        />
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={declaredSafe} onChange={(e) => setDeclaredSafe(e.target.checked)} />
          This text is not confidential (required)
        </label>
        <p className="mt-2 text-xs text-slate-500">
          Live deterministic scan: {liveFindings.length} finding(s){risky ? " — risky text detected" : ""}.
        </p>
        {blockReason && <p className="mt-2 text-sm text-red-700 dark:text-red-300" role="alert">{blockReason}</p>}
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {MODES.map((m) => {
            const reason = reasonFor(m.id);
            return (
              <div key={m.id} className="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                <Button size="sm" variant="secondary" onClick={() => runMode(m.id)} disabled={status === "running" || reason !== null} title={reason ?? m.description}>
                  {reason ? `🔒 ${m.label}` : m.label}
                </Button>
                <p className="mt-1 text-xs text-slate-500">{reason ?? m.description}</p>
              </div>
            );
          })}
        </div>
        <div className="mt-3">
          <Button size="sm" onClick={runAll} disabled={status === "running" || !declaredSafe || risky}>
            {status === "running" ? "Running…" : "Run all four"}
          </Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Local AI status: {caps.status} · App Check: {caps.appCheck ?? "unknown"}
        </p>
      </Card>

      <Card className="overflow-x-auto">
        <h2 className="font-semibold">Results</h2>
        {runs.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No runs yet.</p>
        ) : (
          <table className="mt-2 w-full min-w-[620px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Requested mode</th><th>Observed source</th><th>Latency</th><th>Output</th><th>Detail</th></tr></thead>
            <tbody>
              {runs.map((row) => (
                <tr key={row.mode} className="border-t border-slate-200 align-top dark:border-slate-700">
                  <td className="py-2"><Badge tone="slate">{row.mode}</Badge></td>
                  <td>
                    <InferenceBadge source={row.source} />
                    {row.mode === "prefer_on_device" && row.source === "IN_CLOUD" && <span className="ml-1 text-xs text-amber-700">fell back to cloud</span>}
                    {row.mode === "prefer_in_cloud" && row.source === "ON_DEVICE" && <span className="ml-1 text-xs text-amber-700">fell back to device</span>}
                  </td>
                  <td>{row.latencyMs} ms</td>
                  <td className="max-w-sm whitespace-pre-wrap text-xs">
                    {row.error ?? row.text.slice(0, 400)}
                  </td>
                  <td><Link className="text-xs text-teal-700 underline dark:text-teal-300" to="/app/inspector">Inspector</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
