// src/lib/sync/syncTargets.ts
// Delivery adapters. They never send raw document text; only allowlisted payloads.

import { collection, doc, getDoc, setDoc } from "firebase/firestore";
import { getFirebaseFirestore, getFirebaseAuth, getFirebaseApp, initAppCheck } from "@/src/inference/firebaseClient";
import { getToken } from "firebase/app-check";
import { getConfig } from "@/src/inference/config";
import type { OutboxEvent } from "@/src/storage/indexeddb";
import type { SyncDeliveryResult } from "./types";
import { validateSyncPayload } from "./syncValidator";

function networkError(error: unknown): SyncDeliveryResult {
  return { ok: false, code: "network_error", message: error instanceof Error ? error.message : "network_error", retryable: true };
}

export async function deliverToFirestore(event: OutboxEvent): Promise<SyncDeliveryResult> {
  if (!validateSyncPayload(event.entityType, event.payload)) return { ok: false, code: "invalid_payload", retryable: false };

  const db = getFirebaseFirestore();
  const auth = getFirebaseAuth();
  if (!db || !auth?.currentUser) return { ok: false, code: "not_configured", retryable: false };

  const uid = auth.currentUser.uid;
  const collectionName = event.entityType === "run" ? "runs" : "audit";
  const ref = doc(collection(db, "users", uid, collectionName), event.entityId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return { ok: true, duplicate: true };
    await setDoc(ref, event.payload);
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "firestore_error";
    const retryable = /network|timeout|unavailable|deadline/i.test(message);
    return { ok: false, code: "firestore_error", message, retryable };
  }
}

export async function deliverToBackend(event: OutboxEvent): Promise<SyncDeliveryResult> {
  if (!validateSyncPayload(event.entityType, event.payload)) return { ok: false, code: "invalid_payload", retryable: false };

  const config = getConfig();
  if (!config.enableBackend) return { ok: false, code: "backend_disabled", retryable: false };

  const app = getFirebaseApp();
  if (!app) return { ok: false, code: "not_configured", retryable: false };

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  try {
    const user = getFirebaseAuth()?.currentUser;
    if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
    const appCheck = initAppCheck();
    if (appCheck) {
      const token = await getToken(appCheck);
      if (token.token) headers["X-Firebase-AppCheck"] = token.token;
    }
  } catch {
    return { ok: false, code: "token_failed", retryable: false };
  }

  const baseUrl = config.backendUrl.replace(/\/$/, "");
  const path = event.entityType === "run" ? "/api/v1/runs" : "/api/v1/audit";
  const body = event.entityType === "run"
    ? runToBackendBody(event.payload)
    : auditToBackendBody(event.payload);

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    if (response.ok) return { ok: true };
    if (response.status === 409) return { ok: true, duplicate: true };
    const parsed = await response.json().catch(() => ({})) as { error?: { code?: string } };
    const code = parsed.error?.code ?? `http_${response.status}`;
    return { ok: false, code, message: code, retryable: isRetryableStatus(response.status) };
  } catch (error) {
    return networkError(error);
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

function runToBackendBody(payload: Record<string, unknown>): Record<string, unknown> {
  return {
    id: payload.id,
    documentId: payload.documentId,
    task: payload.task ?? "cloud_analysis",
    requestedMode: payload.requestedMode ?? "only_in_cloud",
    observedSource: payload.observedSource ?? "UNKNOWN",
    model: payload.model ?? "sdk-default",
    status: payload.status,
    latencyMs: payload.latencyMs,
    payloadHash: payload.payloadHash,
    inputChars: payload.inputChars ?? 0,
    outputChars: payload.outputChars,
    errorCode: payload.errorCode,
    createdAt: payload.createdAt,
  };
}

function auditToBackendBody(payload: Record<string, unknown>): Record<string, unknown> {
  return {
    id: payload.id,
    kind: payload.kind,
    at: payload.at,
    docRef: payload.docRef,
    runRef: payload.runRef,
    meta: payload.meta ?? {},
  };
}
