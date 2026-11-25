// backend/src/repositories/runsRepo.ts — SQL only, all parameters bound.
import { query } from "../db";
import { decodeCursor, type RunCreateInput } from "../validators";

export type InsertResult = "created" | "duplicate";

export const runsRepo = {
  async insert(userId: string, r: RunCreateInput): Promise<InsertResult> {
    const existing = await query("SELECT id FROM runs WHERE user_id=$1 AND id=$2", [userId, r.id]);
    if ((existing.rowCount ?? 0) > 0) return "duplicate";
    const res = await query(
      `INSERT INTO runs (id, user_id, document_id, task, requested_mode, observed_source, model, status,
                         latency_ms, payload_hash, input_chars, output_chars, error_code, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       ON CONFLICT (user_id, id) DO NOTHING RETURNING id`,
      [r.id, userId, r.documentId ?? null, r.task, r.requestedMode, r.observedSource, r.model, r.status,
        r.latencyMs ?? null, r.payloadHash ?? null, r.inputChars, r.outputChars ?? null, r.errorCode ?? null,
        r.createdAt],
    );
    return (res.rowCount ?? 0) === 1 ? "created" : "duplicate";
  },

  async list(userId: string, limit: number, cursor?: string, source?: string, status?: string) {
    const decoded = decodeCursor(cursor);
    const conditions = ["user_id=$1"];
    const params: unknown[] = [userId];
    if (decoded) {
      conditions.push("(created_at < $2 OR (created_at = $2 AND id < $3))");
      params.push(new Date(decoded.createdAt), decoded.id);
    }
    if (source) { params.push(source); conditions.push(`observed_source=$${params.length}`); }
    if (status) { params.push(status); conditions.push(`status=$${params.length}`); }
    params.push(limit + 1);
    const res = await query(
      `SELECT id, task, requested_mode AS "requestedMode", observed_source AS "observedSource",
              model, status, latency_ms AS "latencyMs", payload_hash AS "payloadHash",
              input_chars AS "inputChars", output_chars AS "outputChars", error_code AS "errorCode",
              created_at AS "createdAt"
       FROM runs WHERE ${conditions.join(" AND ")}
       ORDER BY created_at DESC, id DESC LIMIT $${params.length}`,
      params,
    );
    const rows = res.rows as Array<{ id: string; createdAt: number | Date }>;
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    return {
      items,
      nextCursor: hasMore && last
        ? Buffer.from(`${new Date(last.createdAt).getTime()}:${last.id}`, "utf8").toString("base64url")
        : null,
    };
  },

  async summary(userId: string) {
    // Aggregates are computed in JS so the query stays portable and never returns raw text.
    const res = await query(
      `SELECT observed_source AS "source", status, latency_ms AS "latencyMs"
       FROM runs WHERE user_id=$1`, [userId],
    );
    const rows = res.rows as Array<{ source: string; status: string; latencyMs: number | null }>;
    const countBy = (key: "source" | "status") => {
      const out: Record<string, number> = {};
      for (const row of rows) {
        const k = String(row[key] ?? "UNKNOWN");
        out[k] = (out[k] ?? 0) + 1;
      }
      return Object.entries(out).map(([name, count]) => ({ name, count }));
    };
    const medianBySource: Array<{ source: string; medianMs: number }> = [];
    const grouped = new Map<string, number[]>();
    for (const row of rows) {
      if (row.latencyMs == null) continue;
      const list = grouped.get(String(row.source)) ?? [];
      list.push(Number(row.latencyMs));
      grouped.set(String(row.source), list);
    }
    for (const [source, values] of grouped) {
      values.sort((a, b) => a - b);
      const mid = Math.floor(values.length / 2);
      const medianMs = values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
      medianBySource.push({ source, medianMs });
    }
    return {
      bySource: countBy("source"),
      byStatus: countBy("status"),
      medianLatency: medianBySource,
      blocked: rows.filter((r) => r.status === "blocked").length,
    };
  },

  async remove(userId: string, id: string): Promise<boolean> {
    const res = await query("DELETE FROM runs WHERE user_id=$1 AND id=$2", [userId, id]);
    return (res.rowCount ?? 0) > 0;
  },
};
