// src/storage/firestore.ts
// OPTIONAL, write-behind metadata sync. This module NEVER sends raw document text,
// placeholder maps, approval nonces or tokens (INV-02/03/04). It stores run metadata only.

import { collection, doc as docRef, setDoc, deleteDoc, getDocs } from "firebase/firestore";
import { getFirebaseFirestore, getFirebaseAuth } from "@/src/inference/firebaseClient";
import type { Run } from "@/src/domain/types";
import { assertMetaSafe } from "@/src/domain/audit";

export interface SyncedRun {
  id: string;
  policy: Run["policy"];
  observedMode: Run["observedMode"];
  status: Run["status"];
  durationMs?: number;
  latencyMs?: number;
  createdAt: number;
  requestedMode?: Run["requestedMode"];
  observedSource?: Run["observedSource"];
  payloadHash?: string;
  inputChars?: number;
  outputChars?: number;
  errorCode?: string;
}

/** Explicit allowlist. No text fields exist here by construction. */
function toSyncedRun(run: Run): SyncedRun {
  const synced: SyncedRun = {
    id: run.id,
    policy: run.policy,
    observedMode: run.observedMode,
    status: run.status,
    durationMs: run.durationMs,
    latencyMs: run.latencyMs,
    createdAt: run.createdAt,
    requestedMode: run.requestedMode,
    observedSource: run.observedSource,
    payloadHash: run.payloadHash,
    inputChars: run.inputChars,
    outputChars: run.outputChars,
    errorCode: run.errorCode,
  };
  if (run.payloadHash) assertMetaSafe({ payloadHash: run.payloadHash });
  return synced;
}

export async function syncRunMetadata(run: Run): Promise<void> {
  const db = getFirebaseFirestore();
  const auth = getFirebaseAuth();
  if (!db || !auth?.currentUser) return;
  await setDoc(docRef(db, "users", auth.currentUser.uid, "runs", run.id), toSyncedRun(run));
}

export async function listSyncedRuns(): Promise<SyncedRun[]> {
  const db = getFirebaseFirestore();
  const auth = getFirebaseAuth();
  if (!db || !auth?.currentUser) return [];
  const snap = await getDocs(collection(db, "users", auth.currentUser.uid, "runs"));
  return snap.docs.map((d) => d.data() as SyncedRun);
}

export async function deleteSyncedRun(runId: string): Promise<void> {
  const db = getFirebaseFirestore();
  const auth = getFirebaseAuth();
  if (!db || !auth?.currentUser) return;
  await deleteDoc(docRef(db, "users", auth.currentUser.uid, "runs", runId));
}

export function isSyncConfigured(): boolean {
  return getFirebaseFirestore() !== null && getFirebaseAuth() !== null;
}
