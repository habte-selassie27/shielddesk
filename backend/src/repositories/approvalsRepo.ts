import { query } from "../db";
import type { ApprovalCreateInput, ApprovalPatchInput } from "../validators";

export const approvalsRepo = {
  async insert(userId: string, a: ApprovalCreateInput): Promise<"created" | "duplicate"> {
    const existing = await query("SELECT id FROM approvals WHERE user_id=$1 AND id=$2", [userId, a.id]);
    if ((existing.rowCount ?? 0) > 0) return "duplicate";
    const res = await query(
      `INSERT INTO approvals (id, user_id, document_id, document_revision, payload_hash, created_at, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (user_id, id) DO NOTHING RETURNING id`,
      [a.id, userId, a.documentId, a.documentRevision, a.payloadHash, new Date(a.createdAt), new Date(a.expiresAt)],
    );
    return (res.rowCount ?? 0) === 1 ? "created" : "duplicate";
  },

  async patch(userId: string, id: string, patch: ApprovalPatchInput): Promise<boolean> {
    const sets: string[] = [];
    const params: unknown[] = [userId, id];
    if (patch.usedAt !== undefined) { params.push(new Date(patch.usedAt)); sets.push(`used_at=$${params.length}`); }
    if (patch.revokedAt !== undefined) { params.push(new Date(patch.revokedAt)); sets.push(`revoked_at=$${params.length}`); }
    const res = await query(
      `UPDATE approvals SET ${sets.join(", ")} WHERE user_id=$1 AND id=$2`,
      params,
    );
    return (res.rowCount ?? 0) > 0;
  },

  async list(userId: string, limit: number) {
    const res = await query(
      `SELECT id, document_id AS "documentId", document_revision AS "documentRevision",
              payload_hash AS "payloadHash", created_at AS "createdAt", expires_at AS "expiresAt",
              used_at AS "usedAt", revoked_at AS "revokedAt"
       FROM approvals WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2`,
      [userId, Math.min(Math.max(limit, 1), 200)],
    );
    return res.rows;
  },
};
