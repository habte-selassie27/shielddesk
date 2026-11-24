// src/domain/approval.ts
// Hash-bound, revision-bound, expiring, single-use approval (INV-10..14).

import type { Approval, SanitizedPayload } from "@/src/domain/types";
import { hashPayload } from "@/src/domain/payload";
import { newId } from "@/src/domain/ids";

export const APPROVAL_TTL_MS = 10 * 60 * 1000;

/** Why an approval cannot authorize a run. Reasons are stable, machine-readable codes. */
export type ApprovalFailureReason =
  | "missing"
  | "expired"
  | "revoked"
  | "used"
  | "revision-mismatch"
  | "hash-mismatch"
  | "document-mismatch";

export interface ApprovalCheckResult {
  ok: boolean;
  reason?: ApprovalFailureReason | string;
}

export interface VerifyOptions {
  now?: number;
  documentId?: string;
}

/**
 * Create an approval bound to the serialized payload hash, document revision
 * and expiry. `now` and `ttlMs` are injectable for deterministic tests.
 */
export async function createApproval(
  payload: SanitizedPayload,
  revision: number,
  documentId?: string,
  now: number = Date.now(),
  ttlMs: number = APPROVAL_TTL_MS,
): Promise<Approval> {
  return {
    id: newId("appr"),
    nonce: newId("nonce"),
    payloadHash: await hashPayload(payload),
    revision,
    approvedAt: now,
    expiresAt: now + ttlMs,
    ...(documentId ? { documentId } : {}),
  };
}

/** Verify every binding before a cloud call. Pure; never mutates the approval. */
export async function verifyApproval(
  payload: SanitizedPayload,
  approval: Approval | null | undefined,
  revision: number,
  options: VerifyOptions = {},
): Promise<ApprovalCheckResult> {
  if (!approval) return { ok: false, reason: "missing" };
  if (approval.revokedAt !== undefined) return { ok: false, reason: "revoked" };
  if (approval.usedAt !== undefined) return { ok: false, reason: "used" };
  const now = options.now ?? Date.now();
  if (now > approval.expiresAt) return { ok: false, reason: "expired" };
  if (approval.revision !== revision) return { ok: false, reason: "revision-mismatch" };
  if (options.documentId && approval.documentId && approval.documentId !== options.documentId) {
    return { ok: false, reason: "document-mismatch" };
  }
  const hash = await hashPayload(payload);
  if (hash !== approval.payloadHash) return { ok: false, reason: "hash-mismatch" };
  return { ok: true };
}

/** Mark an approval as consumed. Call BEFORE dispatching to prevent replay. */
export function markApprovalUsed(approval: Approval, at: number = Date.now()): Approval {
  return { ...approval, usedAt: at };
}

/** Revoke an approval (e.g. after a document edit). */
export function revokeApproval(approval: Approval, at: number = Date.now()): Approval {
  return { ...approval, revokedAt: at };
}

export function isApprovalValid(approval: Approval | null | undefined, now = Date.now()): boolean {
  return Boolean(
    approval &&
      approval.usedAt === undefined &&
      approval.revokedAt === undefined &&
      now <= approval.expiresAt,
  );
}

export function approvalSecondsRemaining(approval: Approval | null | undefined, now = Date.now()): number {
  if (!approval) return 0;
  return Math.max(0, Math.ceil((approval.expiresAt - now) / 1000));
}

/**
 * Backwards-compatible wrapper used by the existing UI and tests.
 * Maps the stable verification reasons to the original hyphenated copy.
 */
export async function authorizeApproval(
  payload: SanitizedPayload,
  approval: Approval | null,
  revision: number,
  now: number = Date.now(),
  documentId?: string,
): Promise<ApprovalCheckResult> {
  const result = await verifyApproval(payload, approval, revision, { now, documentId });
  if (result.ok) return result;
  const reason = result.reason === "hash-mismatch" ? "payload-hash-mismatch" : result.reason;
  return { ok: false, reason };
}
