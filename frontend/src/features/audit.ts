// src/features/audit.ts
// Feature facade for run history and metadata-only audit events.

import {
  AuditEventStore,
  RunStore,
  clearAllLocalData,
  type StoredDocument,
} from "@/src/storage/indexeddb";
import type { AuditEvent, Run } from "@/src/domain/types";
import { newId } from "@/src/domain/ids";
import { enqueueAuditEvent, enqueueRun, isSyncEnabled } from "@/src/lib/sync";

/** Run history (backwards-compatible name used by existing pages). */
export const AuditStore = {
  async append(run: Run): Promise<void> {
    if (!run.id) run = { ...run, id: newId("run") };
    if (await isSyncEnabled()) {
      await enqueueRun(run);
    } else {
      await RunStore.append(run);
    }
  },
  async list(): Promise<Run[]> {
    return RunStore.list();
  },
  async clear(): Promise<void> {
    await RunStore.clear();
  },
};

/** Metadata-only audit log. */
export const EventAuditStore = {
  async append(event: Omit<AuditEvent, "id" | "at"> & { id?: string; at?: number }): Promise<AuditEvent> {
    const complete: AuditEvent = {
      ...event,
      id: event.id ?? newId("audit"),
      at: event.at ?? Date.now(),
    };
    if (await isSyncEnabled()) {
      await enqueueAuditEvent(complete);
    } else {
      await AuditEventStore.append(complete);
    }
    return complete;
  },
  async list(): Promise<AuditEvent[]> {
    return AuditEventStore.list();
  },
  async exportJson(): Promise<string> {
    return JSON.stringify(await AuditEventStore.list(), null, 2);
  },
  async clearAll(): Promise<void> {
    await clearAllLocalData();
  },
};

export function auditDocumentCreated(id: string): Omit<AuditEvent, "id" | "at"> {
  return {
    type: "document",
    severity: "info",
    message: "Document created locally.",
    documentId: id,
    meta: { event: "doc_created" },
  };
}

export function auditScanCompleted(count: number, documentId?: string): Omit<AuditEvent, "id" | "at"> {
  return {
    type: "scan",
    severity: "success",
    message: `Local scan completed with ${count} findings.`,
    documentId,
    meta: { findings: count },
  };
}

export function auditSecretUnlock(documentId?: string): Omit<AuditEvent, "id" | "at"> {
  return {
    type: "secret-unlock-confirmed",
    severity: "warning",
    message: "A locked secret was explicitly unlocked by the user.",
    documentId,
    meta: { confirmed: true },
  };
}

export type { StoredDocument };
