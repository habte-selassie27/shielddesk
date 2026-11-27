// src/lib/sync/syncEngine.ts
// Transactional-outbox synchronization engine. Cloud sync is OFF by default.
// Local writes happen first; delivery is retried with backoff and dead-lettered
// after the configured attempt limit.

import { OutboxStore, type OutboxEvent } from "@/src/storage/indexeddb";
import { AuditEventStore, RunStore, SettingsStore } from "@/src/storage/indexeddb";
import { isSyncEnabled, setSyncEnabled, getSyncDestinations } from "./syncPolicy";
import { validateSyncPayload, toSyncedRun, toSyncedAuditEvent } from "./syncValidator";
import { createOutboxEvent, pendingDue, markSynced, markFailed, markDeadLetter } from "./syncQueue";
import { computeBackoffMs, shouldRetry } from "./syncRetry";
import { resolveDelivery } from "./syncConflictResolver";
import { deliverToFirestore, deliverToBackend } from "./syncTargets";
import type { Run, AuditEvent } from "@/src/domain/types";
import type {
  SyncReport, SyncProgress, SyncEngineOptions, SyncDestination,
} from "./types";
import { MAX_SYNC_ATTEMPTS } from "./types";

let drainPromise: Promise<SyncReport> | null = null;

function defaultOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function newProgress(total: number): SyncProgress {
  return { total, processed: 0, succeeded: 0, failed: 0, deadLettered: 0, skipped: 0 };
}

export async function enqueueRun(run: Run): Promise<ReturnType<typeof createOutboxEvent>[]> {
  if (!(await isSyncEnabled())) {
    await RunStore.append(run);
    return [];
  }

  const payload = toSyncedRun(run);
  if (!validateSyncPayload("run", payload)) throw new Error("run sync payload failed allowlist validation");

  const destinations = await getSyncDestinations();
  const events = destinations.map((destination) =>
    createOutboxEvent({
      entityType: "run",
      entityId: run.id,
      destination,
      eventType: "run_recorded",
      idempotencyKey: `run:${run.id}`,
      payload: payload as Record<string, unknown>,
      orderingKey: run.id,
      createdAt: run.createdAt,
    }),
  );

  await RunStore.appendWithOutbox(run, events);
  return events;
}

export async function enqueueAuditEvent(event: AuditEvent): Promise<ReturnType<typeof createOutboxEvent>[]> {
  if (!(await isSyncEnabled())) {
    await AuditEventStore.append(event);
    return [];
  }

  const payload = toSyncedAuditEvent(event);
  if (!validateSyncPayload("audit_event", payload)) throw new Error("audit sync payload failed allowlist validation");

  const destinations = await getSyncDestinations();
  const events = destinations.map((destination) =>
    createOutboxEvent({
      entityType: "audit_event",
      entityId: event.id,
      destination,
      eventType: "audit_recorded",
      idempotencyKey: `audit:${event.id}`,
      payload: payload as Record<string, unknown>,
      orderingKey: event.id,
      createdAt: event.at,
    }),
  );

  await AuditEventStore.appendWithOutbox(event, events);
  return events;
}

async function deliver(event: OutboxEvent): Promise<{ ok: boolean; duplicate?: boolean; code?: string; message?: string; retryable?: boolean }> {
  if (event.destination === "firestore") return deliverToFirestore(event);
  return deliverToBackend(event);
}

export async function drainSync(options: SyncEngineOptions = {}): Promise<SyncReport> {
  if (drainPromise) return drainPromise;

  const startedAt = Date.now();
  const enabled = await isSyncEnabled();
  const online = options.online ?? defaultOnline();
  const maxAttempts = options.maxAttempts ?? MAX_SYNC_ATTEMPTS;

  const report: SyncReport = {
    startedAt,
    finishedAt: startedAt,
    enabled,
    offline: !online,
    progress: newProgress(0),
    errors: [],
  };

  if (!enabled) {
    report.finishedAt = Date.now();
    return report;
  }

  drainPromise = (async () => {
    if (!online) {
      report.finishedAt = Date.now();
      return report;
    }

    const due = await pendingDue(Date.now());
    report.progress.total = due.length;
    options.onProgress?.(report.progress);

    for (const event of due) {
      report.progress.processed += 1;

      await OutboxStore.markInflight(event.id);

      const result = await deliver(event);
      const resolved = resolveDelivery(result, event.retryCount);

      if (resolved.action === "synced") {
        await markSynced(event.id);
        report.progress.succeeded += 1;
      } else if (resolved.action === "retry") {
        const nextRetryCount = event.retryCount + 1;
        if (shouldRetry(nextRetryCount, maxAttempts)) {
          const delay = computeBackoffMs(nextRetryCount);
          await markFailed(event.id, result.code ?? "retryable", nextRetryCount, Date.now() + delay);
          report.progress.failed += 1;
          report.errors.push({ id: event.id, destination: event.destination, code: result.code ?? "retryable", message: result.message ?? "retryable failure" });
        } else {
          await markDeadLetter(event.id, result.code ?? "max_attempts");
          report.progress.deadLettered += 1;
          report.errors.push({ id: event.id, destination: event.destination, code: result.code ?? "max_attempts", message: result.message ?? "max attempts reached" });
        }
      } else {
        await markDeadLetter(event.id, result.code ?? "permanent_failure");
        report.progress.deadLettered += 1;
        report.errors.push({ id: event.id, destination: event.destination, code: result.code ?? "permanent_failure", message: result.message ?? "permanent failure" });
      }

      options.onProgress?.(report.progress);
    }

    await SettingsStore.set("lastSyncAt", Date.now());
    report.finishedAt = Date.now();
    return report;
  })();

  try {
    return await drainPromise;
  } finally {
    drainPromise = null;
  }
}

export async function getSyncStatus() {
  const enabled = await isSyncEnabled();
  const counts = await OutboxStore.counts();
  const lastSyncAt = await SettingsStore.get<number>("lastSyncAt");
  return {
    enabled,
    online: defaultOnline(),
    pending: counts.pending ?? 0,
    inflight: counts.inflight ?? 0,
    failed: counts.failed ?? 0,
    deadLettered: counts.dead_letter ?? 0,
    synced: counts.synced ?? 0,
    lastSyncAt: lastSyncAt ?? null,
  };
}

export { isSyncEnabled, setSyncEnabled, getSyncDestinations } from "./syncPolicy";
