// app/app/page.tsx
"use client";
import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Card } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { DocumentStore } from "@/src/storage/indexeddb";
import { AuditStore, EventAuditStore } from "@/src/features/audit";
import { aggregateMetrics } from "@/src/features/metrics";
import { DEMO_DOCUMENT_TITLE, makeDemoDocumentText } from "@/src/features/demo";
import type { StoredDocument } from "@/src/storage/indexeddb";
import type { AuditEvent, Run } from "@/src/domain/types";

export default function OverviewPage() {
  const navigate = useNavigate();
  const [docs, setDocs] = React.useState<StoredDocument[]>([]);
  const [runs, setRuns] = React.useState<Run[]>([]);
  const [events, setEvents] = React.useState<AuditEvent[]>([]);

  React.useEffect(() => {
    DocumentStore.list().then(setDocs).catch(() => setDocs([]));
    AuditStore.list().then(setRuns).catch(() => setRuns([]));
    EventAuditStore.list().then(setEvents).catch(() => setEvents([]));
  }, []);

  const m = aggregateMetrics(runs);

  const loadSample = async () => {
    const id = `doc-sample-${Date.now()}`;
    await DocumentStore.put({
      id,
      title: DEMO_DOCUMENT_TITLE,
      text: makeDemoDocumentText(),
      revision: 1,
      updatedAt: Date.now(),
      findings: [],
    });
    navigate(`/app/workspace/${id}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Overview</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void loadSample()}>Load sample</Button>
          <Link to="/app/playground"><Button variant="secondary" size="sm">Open Playground</Button></Link>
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
          <p className="mt-2 text-xs text-slate-400">Observed from your own runs only. No estimated or fabricated values.</p>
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
                  <span className="shrink-0 text-xs text-slate-400">{new Date(event.at).toLocaleTimeString()}</span>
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
                <span className="ml-2 text-xs text-slate-400">rev {d.revision}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
