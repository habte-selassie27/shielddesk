import { query } from "../db";
import type {
  PrivacyPolicyCreateInput,
  RedactionSessionCreateInput,
  BenchmarkRunCreateInput,
  StorageBackupCreateInput,
  SyncEventCreateInput,
  SyncEventPatchInput,
  UserPreferenceCreateInput,
} from "../validators";

export const persistenceRepo = {
  // ---- privacy policies ----
  async createPrivacyPolicy(userId: string, input: PrivacyPolicyCreateInput): Promise<"created" | "duplicate"> {
    const res = await query(
      `INSERT INTO privacy_policies (id, user_id, policy_name, policy_configuration, policy_version, enabled, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,now(),now())
       ON CONFLICT (id) DO NOTHING RETURNING id`,
      [input.id, userId, input.policyName, JSON.stringify(input.policyConfiguration ?? {}), input.policyVersion, input.enabled],
    );
    return (res.rowCount ?? 0) === 1 ? "created" : "duplicate";
  },
  async listPrivacyPolicies(userId: string, limit = 100) {
    const res = await query(
      `SELECT id, policy_name AS "policyName", policy_configuration AS "policyConfiguration",
              policy_version AS "policyVersion", enabled, created_at AS "createdAt", updated_at AS "updatedAt"
       FROM privacy_policies WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2`,
      [userId, limit],
    );
    return res.rows;
  },

  // ---- redaction sessions ----
  async createRedactionSession(userId: string, input: RedactionSessionCreateInput): Promise<"created" | "duplicate"> {
    const res = await query(
      `INSERT INTO redaction_sessions (id, user_id, document_id, entity_count, redaction_count, redaction_policy_version, completed_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,now()) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [input.id, userId, input.documentId ?? null, input.entityCount, input.redactionCount, input.redactionPolicyVersion, input.completedAt ? new Date(input.completedAt) : null],
    );
    return (res.rowCount ?? 0) === 1 ? "created" : "duplicate";
  },
  async listRedactionSessions(userId: string, limit = 100) {
    const res = await query(
      `SELECT id, document_id AS "documentId", entity_count AS "entityCount", redaction_count AS "redactionCount",
              redaction_policy_version AS "redactionPolicyVersion", completed_at AS "completedAt", created_at AS "createdAt"
       FROM redaction_sessions WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2`,
      [userId, limit],
    );
    return res.rows;
  },

  // ---- benchmark runs ----
  async createBenchmarkRun(userId: string, input: BenchmarkRunCreateInput): Promise<"created" | "duplicate"> {
    const res = await query(
      `INSERT INTO benchmark_runs (id, user_id, benchmark_type, inference_mode, model_name, duration_ms, measured_accuracy, dataset_identifier, is_synthetic, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now()) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [input.id, userId, input.benchmarkType, input.inferenceMode, input.modelName, input.durationMs ?? null, input.measuredAccuracy ?? null, input.datasetIdentifier ?? null, input.isSynthetic],
    );
    return (res.rowCount ?? 0) === 1 ? "created" : "duplicate";
  },
  async listBenchmarkRuns(userId: string, limit = 100) {
    const res = await query(
      `SELECT id, benchmark_type AS "benchmarkType", inference_mode AS "inferenceMode", model_name AS "modelName",
              duration_ms AS "durationMs", measured_accuracy AS "measuredAccuracy", dataset_identifier AS "datasetIdentifier",
              is_synthetic AS "isSynthetic", created_at AS "createdAt"
       FROM benchmark_runs WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2`,
      [userId, limit],
    );
    return res.rows;
  },

  // ---- storage backups ----
  async createStorageBackup(userId: string, input: StorageBackupCreateInput): Promise<"created" | "duplicate"> {
    const res = await query(
      `INSERT INTO storage_backups (id, user_id, backup_version, encryption_algorithm, backup_size, created_at)
       VALUES ($1,$2,$3,$4,$5,now()) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [input.id, userId, input.backupVersion, input.encryptionAlgorithm, input.backupSize],
    );
    return (res.rowCount ?? 0) === 1 ? "created" : "duplicate";
  },
  async listStorageBackups(userId: string, limit = 100) {
    const res = await query(
      `SELECT id, backup_version AS "backupVersion", encryption_algorithm AS "encryptionAlgorithm", backup_size AS "backupSize", created_at AS "createdAt"
       FROM storage_backups WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2`,
      [userId, limit],
    );
    return res.rows;
  },

  // ---- sync events ----
  async createSyncEvent(userId: string, input: SyncEventCreateInput): Promise<"created" | "duplicate"> {
    const existing = await query("SELECT id FROM sync_events WHERE user_id=$1 AND idempotency_key=$2", [userId, input.idempotencyKey]);
    if ((existing.rowCount ?? 0) > 0) return "duplicate";
    const id = input.id ?? `sync_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const res = await query(
      `INSERT INTO sync_events (id, user_id, entity_type, entity_id, destination, event_type, idempotency_key, sync_status, retry_count, last_error_code, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now(),now())
       ON CONFLICT (user_id, idempotency_key) DO NOTHING RETURNING id`,
      [id, userId, input.entityType, input.entityId, input.destination, input.eventType, input.idempotencyKey, input.syncStatus, input.retryCount, input.lastErrorCode ?? null],
    );
    return (res.rowCount ?? 0) === 1 ? "created" : "duplicate";
  },
  async listSyncEvents(userId: string, limit = 100, status?: string) {
    const params: unknown[] = [userId];
    const conditions = ["user_id=$1"];
    if (status) { params.push(status); conditions.push(`sync_status=$${params.length}`); }
    params.push(limit);
    const res = await query(
      `SELECT id, entity_type AS "entityType", entity_id AS "entityId", destination, event_type AS "eventType",
              idempotency_key AS "idempotencyKey", sync_status AS "syncStatus", retry_count AS "retryCount",
              last_error_code AS "lastErrorCode", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM sync_events WHERE ${conditions.join(" AND ")} ORDER BY created_at DESC LIMIT $${params.length}`,
      params,
    );
    return res.rows;
  },
  async patchSyncEvent(userId: string, id: string, patch: SyncEventPatchInput): Promise<boolean> {
    const sets: string[] = [];
    const params: unknown[] = [userId, id];
    if (patch.syncStatus !== undefined) { params.push(patch.syncStatus); sets.push(`sync_status=$${params.length}`); }
    if (patch.retryCount !== undefined) { params.push(patch.retryCount); sets.push(`retry_count=$${params.length}`); }
    if (patch.lastErrorCode !== undefined) { params.push(patch.lastErrorCode); sets.push(`last_error_code=$${params.length}`); }
    sets.push("updated_at=now()");
    const res = await query(`UPDATE sync_events SET ${sets.join(", ")} WHERE user_id=$1 AND id=$2`, params);
    return (res.rowCount ?? 0) > 0;
  },

  // ---- user preferences (upsert) ----
  async setUserPreference(userId: string, input: UserPreferenceCreateInput): Promise<void> {
    await query(
      `INSERT INTO user_preferences (user_id, preference_key, preference_value, updated_at)
       VALUES ($1,$2,$3,now())
       ON CONFLICT (user_id, preference_key) DO UPDATE SET preference_value=EXCLUDED.preference_value, updated_at=now()`,
      [userId, input.preferenceKey, JSON.stringify(input.preferenceValue ?? null)],
    );
  },
  async getUserPreference(userId: string, key: string) {
    const res = await query(
      `SELECT preference_key AS "preferenceKey", preference_value AS "preferenceValue", updated_at AS "updatedAt"
       FROM user_preferences WHERE user_id=$1 AND preference_key=$2`,
      [userId, key],
    );
    return res.rows[0] ?? null;
  },
  async listUserPreferences(userId: string, limit = 100) {
    const res = await query(
      `SELECT preference_key AS "preferenceKey", preference_value AS "preferenceValue", updated_at AS "updatedAt"
       FROM user_preferences WHERE user_id=$1 ORDER BY updated_at DESC LIMIT $2`,
      [userId, limit],
    );
    return res.rows;
  },
};
