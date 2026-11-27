// app/spike/page.tsx
// SDK SPIKE HARNESS — verification only, not a user feature (AGENTS.md Part 10.2).
"use client";
import * as React from "react";
import { Link } from "react-router-dom";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { InferenceBadge } from "@/src/components/ui/InferenceBadge";
import {
  checkSpikeEnvironment,
  runSpikeStep,
  runAllSpikeSteps,
  spikeSteps,
  SPIKE_PROMPT,
  type SpikeEnvironment,
  type SpikeStepResult,
} from "@/src/inference/__spike__/hello-hybrid";

export default function SpikePage() {
  const [environment, setEnvironment] = React.useState<SpikeEnvironment | null>(null);
  const [results, setResults] = React.useState<SpikeStepResult[]>([]);
  const [busy, setBusy] = React.useState(false);

  const check = async () => {
    setBusy(true);
    setEnvironment(await checkSpikeEnvironment());
    setBusy(false);
  };

  const runOne = async (index: number) => {
    setBusy(true);
    const config = spikeSteps()[index];
    const result = await runSpikeStep(config);
    setResults((previous) => [...previous.filter((r) => r.step !== result.step), result].sort((a, b) => a.step.localeCompare(b.step)));
    setBusy(false);
  };

  const runAll = async () => {
    setBusy(true);
    setResults(await runAllSpikeSteps());
    setBusy(false);
  };

  const report = environment
    ? JSON.stringify(
        {
          environment: {
            ...environment,
            capability: { status: environment.capability.status, message: environment.capability.message },
          },
          results,
        },
        null,
        2,
      )
    : "";

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Badge tone="amber">VERIFICATION HARNESS — not a user feature</Badge>
          <h1 className="mt-2 text-2xl font-semibold">Firebase AI Logic hybrid spike (A–F)</h1>
        </div>
        <Link to="/" className="text-sm text-teal-700 underline dark:text-teal-300">Back to ShieldDesk</Link>
      </div>

      <p className="text-sm text-slate-500">
        Fixed synthetic prompt only: <span className="font-mono">&ldquo;{SPIKE_PROMPT}&rdquo;</span>. No document text is used. Modes B and E may send this prompt to the cloud.
      </p>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">A · Environment</h2>
          <Button size="sm" variant="secondary" onClick={check} disabled={busy}>Check environment</Button>
        </div>
        {!environment ? (
          <p className="mt-2 text-sm text-slate-500">Not checked yet.</p>
        ) : (
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-500">Firebase config present</dt><dd>{environment.configPresent ? "yes" : "no"}</dd></div>
            <div><dt className="text-slate-500">Firebase SDK (package.json)</dt><dd className="font-mono">{environment.firebaseSdkVersion}</dd></div>
            <div><dt className="text-slate-500">App Check token</dt><dd><Badge tone={environment.appCheck === "token_ok" ? "green" : "amber"}>{environment.appCheck}</Badge></dd></div>
            <div><dt className="text-slate-500">App Check provider</dt><dd className="font-mono">{environment.appCheckProvider}</dd></div>
            <div><dt className="text-slate-500">App Check token claims (decoded, no secret)</dt><dd className="font-mono text-[11px]">{environment.appCheckClaims ? JSON.stringify(environment.appCheckClaims) : "unavailable"}</dd></div>
            <div><dt className="text-slate-500">Online</dt><dd>{environment.online ? "yes" : "no"}</dd></div>
            <div><dt className="text-slate-500">Cloud model from config</dt><dd className="font-mono">{environment.cloudModelConfigured ? "configured" : "SDK default"}</dd></div>
            <div><dt className="text-slate-500">F · LanguageModel.availability()</dt><dd className="font-mono">{environment.rawAvailability}</dd></div>
            <div><dt className="text-slate-500">Local capability state</dt><dd><Badge tone={environment.capability.status === "supported" ? "green" : "amber"}>{environment.capability.status}</Badge></dd></div>
          </dl>
        )}
        {environment?.capability.message && <p className="mt-2 text-xs text-slate-500">{environment.capability.message}</p>}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">B–E · Real calls</h2>
          <Button size="sm" onClick={runAll} disabled={busy}>{busy ? "Running…" : "Run all four"}</Button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {spikeSteps().map((config, index) => (
            <Button key={config.step} size="sm" variant="secondary" onClick={() => runOne(index)} disabled={busy}>
              {config.step} · {config.label}
            </Button>
          ))}
        </div>
        {results.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No calls made yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-slate-500"><th className="py-2">Step</th><th>Requested mode</th><th>Observed source</th><th>Latency</th><th>Detail</th></tr>
              </thead>
              <tbody>
                {results.map((result) => (
                  <tr key={result.step} className="border-t border-slate-200 align-top dark:border-slate-700">
                    <td className="py-2 font-mono">{result.step}</td>
                    <td className="font-mono text-xs">{result.mode}</td>
                    <td>{result.ok && result.observed ? <InferenceBadge source={result.observed} /> : <Badge tone="red">{result.errorCode ?? "failed"}</Badge>}</td>
                    <td>{result.latencyMs ?? "—"} ms</td>
                    <td className="text-xs">{result.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {report && (
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Copy results into docs/firebase-api-notes.md</h2>
            <Button size="sm" variant="secondary" onClick={() => navigator.clipboard?.writeText(report)}>Copy</Button>
          </div>
          <pre className="mt-2 max-h-64 overflow-auto rounded bg-slate-100 p-2 font-mono text-xs dark:bg-slate-800">{report}</pre>
        </Card>
      )}

      <p className="text-xs text-slate-500">
        Record exact symbol names, observed sources, browser version and App Check state after successful runs. A missing source stays UNKNOWN and is never inferred from latency.
      </p>
    </main>
  );
}
