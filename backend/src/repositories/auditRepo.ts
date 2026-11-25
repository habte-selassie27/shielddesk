import { query } from "../db";
import type { AuditCreateInput } from "../validators";
import { decodeCursor } from "../validators/common";

export const auditRepo = {
  async insert(userId: string, e: AuditCreateInput): Promise<"created" | "duplicate"> {
    const existing = await query("SELECT id FROM audit_events WHERE user_id=$1 AND id=$2", [userId, e.id]);
    if ((existing.rowCount ?? 0) > 0) return "duplicate";
    const res = await query(
      `INSERT INTO audit_events (id, user_id, kind, at, document_id, run_id, meta)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (user_id, id) DO NOTHING RETURNING id`,
      [e.id, userId, e.kind, new Date(e.at), e.docRef ?? null, e.runRef ?? null, JSON.stringify(e.meta)],
    );
    return (res.rowCount ?? 0) === 1 ? "created" : "duplicate";
  },

  async list(userId: string, limit: number, cursor?: string, kind?: string) {
    const decoded = decodeCursor(cursor);
    const conditions = ["user_id=$1"];
    const params: unknown[] = [userId];
    if (decoded) {
      conditions.push("(at, id) < ($2, $3)");
      params.push(new Date(decoded.createdAt), decoded.id);
    }
    if (kind) { params.push(kind); conditions.push(`kind=$${params.length}`); }
    params.push(limit + 1);
    const res = await query(
      `SELECT id, kind, at, document_id AS "docRef", run_id AS "runRef", meta
       FROM audit_events WHERE ${conditions.join(" AND ")}
       ORDER BY at DESC, id DESC LIMIT $${params.length}`,
      params,
    );
    const rows = res.rows as Array<{ id: string; at: number | Date }>;
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    return {
      items,
      nextCursor: hasMore && last
        ? Buffer.from(`${new Date(last.at).getTime()}:${last.id}`, "utf8").toString("base64url")
        : null,
    };
  },
};
