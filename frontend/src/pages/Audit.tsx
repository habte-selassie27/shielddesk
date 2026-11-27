// app/app/audit/page.tsx
// Metadata-only audit log, export, and typed clear-all confirmation.
"use client";
import * as React from "react";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { EventAuditStore } from "@/src/features/audit";
import { aggregateMetrics } from "@/src/features/metrics";
import { AuditStore } from "@/src/features/audit";
import { shortId } from "@/src/domain/ids";
import type { AuditEvent } from "@/src/domain/types";

export default function AuditPage() {
  const [events, setEvents] = React.useState<AuditEvent[]>([]);
  const [runsCount, setRunsCount] = React.useState(0);
  const [filter, setFilter] = React.useState("all");
  const [confirmText, setConfirmText] = React.useState("");
  const [showClear, setShowClear] = React.useState(false);
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [groupByRequest, setGroupByRequest] = React.useState(false);

  const refresh = React.useCallback(() => {
    EventAuditStore.list().then(setEvents).catch(() => setEvents([]));
    AuditStore.list().then((runs) => setRunsCount(aggregateMetrics(runs).blockedRuns)).catch(() => setRunsCount(0));
  }, []);

  React.useEffect(() => { refresh(); }, [refresh]);

  const inRange = (at: number): boolean => {
    if (from && at < new Date(`${from}T00:00:00`).getTime()) return false;
    if (to && at > new Date(`${to}T23:59:59`).getTime()) return false;
    return true;
  };
  const filtered = events.filter((e) => (filter === "all" || e.type === filter) && inRange(e.at));

  /** Group by the shared request id so a full lifecycle can be inspected at once. */
  const grouped = React.useMemo(() => {
    if (!groupByRequest) return null;
    const groups = new Map<string, AuditEvent[]>();
    for (const event of filtered) {
      const key = typeof event.meta?.requestId === "string" ? event.meta.requestId : "ungrouped";
      const list = groups.get(key) ?? [];
      list.push(event);
      groups.set(key, list);
    }
    return Array.from(groups.entries()).sort((a, b) => (b[1][0]?.at ?? 0) - (a[1][0]?.at ?? 0));
  }, [filtered, groupByRequest]);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "shielddesk-audit.json";
    anchor.click();
    URL.revokeObjectURL(url);
    void EventAuditStore.append({ type: "export-created", severity: "info", message: "Audit exported by the user.", meta: { events: filtered.length } });
  };

  const exportCsv = () => {
    const head = "id,type,at,documentId,runId,meta\n";
    const rows = filtered.map((e) => [
      e.id, e.type, e.at, e.documentId ?? "", e.runId ?? "", JSON.stringify(e.meta ?? {}),
    ].map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([head + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "shielddesk-audit.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    void EventAuditStore.append({ type: "export-created", severity: "info", message: "Audit exported as CSV.", meta: { events: filtered.length, format: "csv" } });
  };

  const clear = async () => {
    if (confirmText !== "DELETE") return;
    await EventAuditStore.clearAll();
    setConfirmText("");
    setShowClear(false);
    refresh();
  };

  const renderEvent = (event: AuditEvent) => (
    <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={event.severity === "danger" ? "red" : event.severity === "warning" ? "amber" : event.severity === "success" ? "green" : "slate"}>
            {event.type}
          </Badge>
          {typeof event.meta?.requestId === "string" && (
            <span className="font-mono text-[11px] text-slate-500">{shortId(event.meta.requestId, 14)}</span>
          )}
          <span className="text-xs text-slate-500 dark:text-slate-400">{shortId(event.id)}</span>
        </div>
        <p className="mt-1">{event.message}</p>
        {event.meta && Object.keys(event.meta).length > 0 && (
          <p className="mt-1 font-mono text-xs text-slate-500">{JSON.stringify(event.meta)}</p>
        )}
      </div>
      <time className="text-xs text-slate-500 dark:text-slate-400">{new Date(event.at).toLocaleString()}</time>
    </li>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Privacy audit</h1>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={exportJson}>Export JSON</Button>
          <Button variant="secondary" size="sm" onClick={exportCsv}>Export CSV</Button>
          <Button variant="danger" size="sm" onClick={() => setShowClear(true)}>Clear all local data</Button>
        </div>
      </div>
      <p className="text-sm text-slate-500">
        Audit contains metadata only — no document text, no placeholder map. Blocked transmissions so far: <strong>{runsCount}</strong>.
      </p>

      <div className="flex flex-wrap gap-2">
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800" aria-label="Filter audit events">
          <option value="all">All events</option>
          <option value="scan">Scans</option>
          <option value="approval-created">Approvals</option>
          <option value="blocked-transmission">Blocked transmissions</option>
          <option value="untrusted-run">Untrusted runs</option>
          <option value="request-created">Request created</option>
          <option value="scan-completed">Scans completed</option>
          <option value="sanitized">Sanitizations</option>
          <option value="policy-decision">Policy decisions</option>
          <option value="approval-recorded">Approvals recorded</option>
          <option value="inference-started">Inference started</option>
          <option value="source-observed">Source observed</option>
          <option value="cloud-fallback">Cloud fallbacks</option>
          <option value="result-delivered">Results delivered</option>
          <option value="secret-unlock-confirmed">Secret unlocks</option>
          <option value="export-created">Exports</option>
          <option value="data-cleared">Data cleared</option>
        </select>
        <label className="self-center text-xs text-slate-500" htmlFor="audit-from">From</label>
        <input id="audit-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-600 dark:bg-slate-800" />
        <label className="self-center text-xs text-slate-500" htmlFor="audit-to">To</label>
        <input id="audit-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-600 dark:bg-slate-800" />
        <label className="flex items-center gap-2 self-center text-xs">
          <input type="checkbox" checked={groupByRequest} onChange={(e) => setGroupByRequest(e.target.checked)} />
          Group by request
        </label>
      </div>
      <p className="text-xs text-slate-500">
        Retention: events stay on this device only until you clear them. Exports are local downloads. No document text is stored here.
      </p>

      <Card>
        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500">No audit events match these filters.</p>
        ) : grouped ? (
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {grouped.map(([requestId, group]) => (
              <details key={requestId} className="py-2" open={group.length <= 6}>
                <summary className="cursor-pointer text-sm font-medium">
                  <span className="font-mono">{requestId === "ungrouped" ? "No request id" : shortId(requestId, 18)}</span>
                  <span className="ml-2 text-xs text-slate-500">{group.length} event(s)</span>
                </summary>
                <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">{group.map(renderEvent)}</ul>
              </details>
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-700">{filtered.map(renderEvent)}</ul>
        )}
      </Card>

      {showClear && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="clear-title">
          <div className="w-full max-w-md rounded-xl bg-white p-4 dark:bg-slate-900">
            <h2 id="clear-title" className="text-lg font-semibold">Clear all local data</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This deletes every document, run, approval and setting on this device. Type <strong>DELETE</strong> to confirm.
            </p>
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
              aria-label="Type DELETE"
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowClear(false)}>Cancel</Button>
              <Button variant="danger" onClick={clear} disabled={confirmText !== "DELETE"}>Delete everything</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
