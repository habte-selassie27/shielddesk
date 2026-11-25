// backend/src/repositories/runRepository.ts
import { query } from "../db";
import type { NewRunInput, RunRecord } from "../models/documentModel";

const COLUMNS =
  'id, policy, observed_mode AS "observedMode", status, duration_ms AS "durationMs", latency_ms AS "latencyMs", requested_mode AS "requestedMode", observed_source AS "observedSource", payload_hash AS "payloadHash", input_chars AS "inputChars", output_chars AS "outputChars", error_code AS "errorCode", created_at AS "createdAt"';

export const runRepository = {
  async list(uid?: string): Promise<RunRecord[]> {
    const res = uid
      ? await query(`SELECT ${COLUMNS} FROM runs WHERE user_id=$1 ORDER BY created_at DESC LIMIT 200`, [uid])
      : await query(`SELECT ${COLUMNS} FROM runs ORDER BY created_at DESC LIMIT 200`);
    return res.rows as RunRecord[];
  },
  async insert(input: NewRunInput): Promise<string> {
    const res = await query(
      `INSERT INTO runs (id, user_id, policy, observed_mode, status, duration_ms, latency_ms, requested_mode, observed_source, payload_hash, input_chars, output_chars, error_code, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       ON CONFLICT (id) DO UPDATE SET policy=EXCLUDED.policy, observed_mode=EXCLUDED.observed_mode, status=EXCLUDED.status,
         duration_ms=EXCLUDED.duration_ms, latency_ms=EXCLUDED.latency_ms, requested_mode=EXCLUDED.requested_mode,
         observed_source=EXCLUDED.observed_source, payload_hash=EXCLUDED.payload_hash, input_chars=EXCLUDED.input_chars,
         output_chars=EXCLUDED.output_chars, error_code=EXCLUDED.error_code, created_at=EXCLUDED.created_at
       RETURNING id`,
      [
        input.id, input.userId ?? null, input.policy, input.observedMode, input.status,
        input.durationMs ?? null, input.latencyMs ?? null, input.requestedMode ?? null,
        input.observedSource ?? null, input.payloadHash ?? null, input.inputChars ?? null,
        input.outputChars ?? null, input.errorCode ?? null, input.createdAt,
      ],
    );
    return (res.rows[0] as { id: string }).id;
  },
  async delete(id: string): Promise<boolean> {
    const res = await query("DELETE FROM runs WHERE id=$1", [id]);
    return (res.rowCount ?? 0) > 0;
  },
};
