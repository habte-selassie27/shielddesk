// app/app/inspector/:requestId — first-class request detail view.
// Reconstructs the full privacy-aware lifecycle from persisted metadata only.
"use client";
import * as React from "react";
import { Link, useParams } from "react-router-dom";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { InferenceBadge, ModeBadge } from "@/src/components/ui/InferenceBadge";
import { AuditStore, EventAuditStore } from "@/src/features/audit";
import { buildTrace, policyLabel } from "@/src/features/requestPipeline";
import { explainSource } from "@/src/inference/observed";
import { shortId } from "@/src/domain/ids";
import type { AuditEvent, InferenceSource, Run } from "@/src/domain/types";

export default function RequestDetail() {
  const { requestId = "" } = useParams();
  const [runs, setRuns] = React.useState<Run[]>([]);
  const [events, setEvents] = React.useState<AuditEvent[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    Promise.all([AuditStore.list(), EventAuditStore.list()])
      .then(([allRuns, allEvents]) => {
        if (!active) return;
        setRuns(allRuns.filter((r) => r.requestId === requestId));
        setEvents(allEvents.filter((e) => e.meta?.requestId === requestId));
      })
      .catch(() => undefined)
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestId]);

  const timeline = React.useMemo(() =>
    events.slice().sort((a, b) => a.at - b.at).map((event) => ({
      at: event.at,
      label: event.type,
      detail: event.message,
    })), [events]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Request detail</h1>
          <p className="mt-1 font-mono text-sm">{requestId}</p>
        </div>
        <Link to="/app/inspector"><Button size="sm" variant="secondary">← Back to Inspector</Button></Link>
      </div>
      <p className="rounded-lg border border-slate-200 p-2 text-xs text-slate-500 dark:border-slate-700">
        Evidence comes from the Firebase AI Logic SDK response and metadata recorded by ShieldDesk. This is <strong>not</strong> cryptographic attestation or independent hardware verification. No raw document text is stored here.
      </p>

      <Card>
        <h2 className="font-semibold">Runs in this request</h2>
        {loading ? (
          <p className="mt-2 text-sm text-slate-500">Loading…</p>
        ) : runs.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No runs carry this request ID. It may belong to a blocked preflight or older data.</p>
        ) : (
          <div className="mt-2 space-y-3">
            {runs.map((run) => (
              <div key={run.id} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
                <div className="flex flex-wrap items-center gap-2">
                  <ModeBadge mode={run.requestedMode} />
                  <InferenceBadge source={(run.observedSource ?? "UNKNOWN") as InferenceSource} />
                  <Badge tone={run.status === "succeeded" ? "green" : run.status === "untrusted" ? "red" : "amber"}>{run.status}</Badge>
                  {run.fallback && <Badge tone="amber">Fallback observed</Badge>}
                </div>
                <dl className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
                  <div><dt className="inline text-slate-500">Task: </dt><dd className="inline">{run.task ?? "—"}</dd></div>
                  <div><dt className="inline text-slate-500">Policy: </dt><dd className="inline">{run.privacyPolicy ? policyLabel(run.privacyPolicy as Parameters<typeof policyLabel>[0]) : run.policy}</dd></div>
                  <div><dt className="inline text-slate-500">Model: </dt><dd className="inline font-mono">{run.model ?? run.modelConfig ?? "sdk-default"}</dd></div>
                  <div><dt className="inline text-slate-500">Latency: </dt><dd className="inline">{run.latencyMs ?? run.durationMs ?? "—"} ms</dd></div>
                  <div><dt className="inline text-slate-500">Findings / redactions: </dt><dd className="inline">{run.findingsCount ?? "—"} / {run.redactionCount ?? "—"}</dd></div>
                  <div><dt className="inline text-slate-500">Approval: </dt><dd className="inline font-mono">{shortId(run.approvalId, 12)}</dd></div>
                  <div><dt className="inline text-slate-500">Payload hash: </dt><dd className="inline font-mono">{shortId(run.payloadHash, 12)}</dd></div>
                  <div><dt className="inline text-slate-500">Error: </dt><dd className="inline">{run.errorCode ?? "—"}</dd></div>
                </dl>
                <p className="mt-2 text-xs text-slate-500">
                  {explainSource((run.observedSource ?? "UNKNOWN") as InferenceSource, run.requestedMode ?? "unknown")}
                </p>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs text-slate-500">Derived stages for this run</summary>
                  <ol className="mt-2 space-y-1 border-l border-slate-300 pl-3 text-xs dark:border-slate-600">
                    {buildTrace(run, events).map((step, index) => (
                      <li key={`${step.stage}-${index}`}>
                        <span className="font-medium">{step.label}</span> — {step.detail}
                        <time className="ml-2 text-slate-500">{new Date(step.at).toLocaleTimeString()}</time>
                      </li>
                    ))}
                  </ol>
                </details>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold">Lifecycle events</h2>
        {timeline.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No lifecycle events were recorded for this request.</p>
        ) : (
          <ol className="mt-3 space-y-2 border-l border-slate-300 pl-4 text-sm dark:border-slate-600">
            {timeline.map((event, index) => (
              <li key={`${event.label}-${index}`} className="relative">
                <span className="absolute -left-[21px] top-2 h-2 w-2 rounded-full bg-teal-500" aria-hidden="true" />
                <div className="font-medium">{event.label}</div>
                <div className="text-xs text-slate-500">{event.detail}</div>
                <time className="text-xs text-slate-500">{new Date(event.at).toLocaleTimeString()}</time>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
