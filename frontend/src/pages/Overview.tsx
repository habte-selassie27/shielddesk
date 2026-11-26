// app/app/page.tsx
"use client";
import * as React from "react";
import { Link } from "react-router-dom";
import { Card } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { DocumentStore } from "@/src/storage/indexeddb";
import { AuditStore, EventAuditStore } from "@/src/features/audit";
import { aggregateMetrics } from "@/src/features/metrics";
import type { StoredDocument } from "@/src/storage/indexeddb";
import type { AuditEvent, Run } from "@/src/domain/types";

export default function OverviewPage() {
  const [docs, setDocs] = React.useState<StoredDocument[]>([]);
  const [runs, setRuns] = React.useState<Run[]>([]);
  const [events, setEvents] = React.useState<AuditEvent[]>([]);

  React.useEffect(() => {
    DocumentStore.list().then(setDocs).catch(() => setDocs([]));
    AuditStore.list().then(setRuns).catch(() => setRuns([]));
    EventAuditStore.list().then(setEvents).catch(() => setEvents([]));
  }, []);

  const m = aggregateMetrics(runs);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Overview</h1>
        <div className="flex flex-wrap gap-2">
          <Link to="/app/workspace"><Button variant="secondary" size="sm">Workspace</Button></Link>
          <Link to="/app/privacy"><Button variant="secondary" size="sm">Privacy Firewall</Button></Link>
          <Link to="/app/inspector"><Button variant="secondary" size="sm">Inference Inspector</Button></Link>
          <Link to="/app/workspace"><Button size="sm">New document</Button></Link>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <div className="text-sm text-slate-500">Local documents</div>
          <div className="mt-1 text-2xl font-bold">{docs.length}</div>
        </Card>
        <Card>
          <div className="text-sm text-slate-500">Completed runs</div>
          <div className="mt-1 text-2xl font-bold">{m.completedRuns}</div>
        </Card>
        <Card>
          <div className="text-sm text-slate-500">Blocked transmissions</div>
          <div className="mt-1 text-2xl font-bold">{m.blockedRuns}</div>
        </Card>
      </div>
      <Card>
        <h2 className="font-semibold">Privacy-aware hybrid AI lifecycle</h2>
        <p className="mt-1 text-xs text-slate-500">
          One request ID connects the Workspace action, Firewall decision, Firebase AI Logic execution and Inspector trace.
        </p>
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 p-2 dark:border-slate-700"><div className="text-lg font-bold">{runs.length}</div><div className="text-slate-500">AI attempts</div></div>
          <div className="rounded-lg border border-slate-200 p-2 dark:border-slate-700"><div className="text-lg font-bold">{m.completedRuns}</div><div className="text-slate-500">Completed</div></div>
          <div className="rounded-lg border border-slate-200 p-2 dark:border-slate-700"><div className="text-lg font-bold">{runs.filter((r) => r.status === "failed" || r.status === "untrusted").length}</div><div className="text-slate-500">Failed / untrusted</div></div>
          <div className="rounded-lg border border-slate-200 p-2 dark:border-slate-700"><div className="text-lg font-bold">{runs.filter((r) => (r.requestedMode === "prefer_on_device" && r.observedSource === "IN_CLOUD") || (r.requestedMode === "prefer_in_cloud" && r.observedSource === "ON_DEVICE")).length}</div><div className="text-slate-500">Observed fallbacks</div></div>
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <div className="text-sm text-slate-500">Observed local</div>
          <div className="mt-1 text-2xl font-bold">{m.observedLocal}</div>
        </Card>
        <Card>
          <div className="text-sm text-slate-500">Observed cloud</div>
          <div className="mt-1 text-2xl font-bold">{m.observedCloud}</div>
        </Card>
        <Card>
          <div className="text-sm text-slate-500">Observed unknown</div>
          <div className="mt-1 text-2xl font-bold">{m.observedUnknown}</div>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Median latency</h2>
          <p className="mt-2 text-sm text-slate-500">On-device: {m.medianLatencyMs.local ?? "—"} ms</p>
          <p className="text-sm text-slate-500">Cloud: {m.medianLatencyMs.cloud ?? "—"} ms</p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Observed from your own runs only. No estimated or fabricated values.</p>
        </Card>
        <Card>
          <h2 className="font-semibold">Recent activity</h2>
          {events.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No activity yet.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {events.slice(0, 8).map((event) => (
                <li key={event.id} className="flex justify-between gap-2">
                  <span>{event.type}: {event.message}</span>
                  <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{new Date(event.at).toLocaleTimeString()}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Card>
        <h2 className="font-semibold">Recent documents</h2>
        {docs.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No documents yet. Create one or open the synthetic demo.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">
            {docs.slice(0, 5).map((d) => (
              <li key={d.id} className="py-2">
                <Link to={`/app/workspace/${d.id}`} className="text-teal-700 hover:underline dark:text-teal-300">
                  {d.title}
                </Link>
                <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">rev {d.revision}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
