// src/lib/sync/syncQueue.ts
// Local outbox queue helpers. One outbox record per destination keeps delivery
// idempotent and lets a failure on one destination retry independently.

import { OutboxStore, type OutboxEvent } from "@/src/storage/indexeddb";
import type { SyncDestination, SyncStatus } from "./types";
import { validateSyncPayload } from "./syncValidator";

export interface EnqueueInput {
  id?: string;
  createdAt?: number;
  entityType: string;
  entityId: string;
  destination: SyncDestination;
  eventType: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  orderingKey?: string;
}

export function createOutboxEvent(input: EnqueueInput): OutboxEvent {
  if (!validateSyncPayload(input.entityType, input.payload)) {
    throw new Error(`sync payload failed allowlist validation for ${input.entityType}`);
  }
  const now = input.createdAt ?? Date.now();
  return {
    id: input.id ?? `${input.entityId}:${input.destination}`,
    createdAt: now,
    updatedAt: now,
    entityType: input.entityType,
    entityId: input.entityId,
    destination: input.destination,
    eventType: input.eventType,
    idempotencyKey: input.idempotencyKey,
    status: "pending",
    retryCount: 0,
    payload: input.payload as OutboxEvent["payload"],
    orderingKey: input.orderingKey ?? input.entityId,
  };
}

export async function enqueueSyncEvent(input: EnqueueInput): Promise<{ event: OutboxEvent; created: boolean }> {
  const event = createOutboxEvent(input);
  const existing = await OutboxStore.get(event.id);
  if (existing) return { event: existing, created: false };
  await OutboxStore.enqueue(event);
  return { event, created: true };
}

export async function pendingDue(now = Date.now()): Promise<OutboxEvent[]> {
  const rows = await OutboxStore.pending(1000);
  return rows
    .filter((row) => !row.nextAttemptAt || row.nextAttemptAt <= now)
    .sort((a, b) => a.createdAt - b.createdAt || String(a.id).localeCompare(String(b.id)));
}

export async function markSynced(id: string): Promise<void> {
  await OutboxStore.markSynced(id);
}

export async function markFailed(id: string, code: string, retryCount: number, nextAttemptAt?: number): Promise<void> {
  await OutboxStore.markFailed(id, code, retryCount);
  if (nextAttemptAt !== undefined) {
    const row = await OutboxStore.get(id);
    if (row) await OutboxStore.enqueue({ ...row, nextAttemptAt, updatedAt: Date.now() });
  }
}

export async function markDeadLetter(id: string, code: string): Promise<void> {
  await OutboxStore.markDeadLetter(id, code);
}

export async function syncCounts(): Promise<Record<SyncStatus, number>> {
  return OutboxStore.counts() as Promise<Record<SyncStatus, number>>;
}
