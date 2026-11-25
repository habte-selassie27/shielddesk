// backend/src/repositories/metadataRepository.ts
// Parameterised SQL only. No HTTP types here.

import { query } from "../db";
import type { AuditCreateInput, ApprovalCreateInput } from "../validators";

function at(ms: number): Date {
  return new Date(ms);
}

export const metadataRepository = {
  async ensureUser(uid: string): Promise<void> {
    await query("INSERT INTO users (id) VALUES ($1) ON CONFLICT (id) DO NOTHING", [uid]);
  },

  async appendAudit(uid: string, input: AuditCreateInput): Promise<void> {
    await this.ensureUser(uid);
    await query(
      `INSERT INTO audit_events (id, user_id, kind, at, document_id, run_id, meta)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO NOTHING`,
      [input.id, uid, input.kind, at(input.at), input.documentId ?? null, input.runId ?? null, JSON.stringify(input.meta)],
    );
  },

  async listAudit(uid: string, limit: number): Promise<unknown[]> {
    const res = await query(
      "SELECT id, kind, at, document_id AS \"documentId\", run_id AS \"runId\", meta FROM audit_events WHERE user_id=$1 ORDER BY at DESC LIMIT $2",
      [uid, Math.min(Math.max(limit, 1), 200)],
    );
    return res.rows;
  },

  async recordApproval(uid: string, input: ApprovalCreateInput): Promise<void> {
    await this.ensureUser(uid);
    await query(
      `INSERT INTO approvals (id, user_id, document_id, document_revision, payload_hash, created_at, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO NOTHING`,
      [input.id, uid, input.documentId, input.documentRevision, input.payloadHash, at(input.createdAt), at(input.expiresAt)],
    );
  },

  async listApprovals(uid: string, limit: number): Promise<unknown[]> {
    const res = await query(
      `SELECT id, document_id AS "documentId", document_revision AS "documentRevision", payload_hash AS "payloadHash",
              created_at AS "createdAt", expires_at AS "expiresAt", used_at AS "usedAt", revoked_at AS "revokedAt"
       FROM approvals WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2`,
      [uid, Math.min(Math.max(limit, 1), 200)],
    );
    return res.rows;
  },

  async summary(uid: string): Promise<Record<string, unknown>> {
    const bySource = await query(
      `SELECT observed_source AS "source", status, count(*)::int AS count
       FROM runs WHERE user_id=$1 GROUP BY observed_source, status`,
      [uid],
    );
    const blocked = await query("SELECT count(*)::int AS count FROM runs WHERE user_id=$1 AND status='blocked'", [uid]);
    return {
      bySource: bySource.rows,
      blocked: (blocked.rows[0] as { count: number }).count,
    };
  },

  async deleteUser(uid: string): Promise<boolean> {
    const res = await query("DELETE FROM users WHERE id=$1", [uid]);
    return (res.rowCount ?? 0) > 0;
  },
};
