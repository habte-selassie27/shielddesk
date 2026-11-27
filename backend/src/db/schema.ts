// backend/src/db/schema.ts
//
// Canonical Drizzle schema (PostgreSQL). STRICT NO-RAW GUARANTEE:
// no column anywhere stores original document text, extracted sensitive values,
// raw prompts, unredacted AI responses, placeholder->original maps, tokens,
// passwords, API keys, or nonce secrets. `title_hash`, not titles.
// PostgreSQL is authoritative for APPROVED METADATA only. Originals stay in
// the user's browser IndexedDB. Firestore is not authoritative.
//
// Additive to the existing sql/*.sql schema (documents_meta, runs, approvals,
// audit_events, users). Existing hand-written repos keep working.

import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uuid,
  bigint,
  check,
  unique,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

// ---- existing (mirrored, not recreated) ----
export const users = pgTable("users", {
  id: text("id").primaryKey(), // existing TEXT id; firebase_uid separate
  firebaseUid: text("firebase_uid"),
  createdAt,
});

export const documentsMeta = pgTable("documents_meta", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  titleHash: text("title_hash").notNull(),
  revision: integer("revision").notNull(),
  charsOriginal: integer("chars_original").notNull(),
  fileType: text("file_type"),
  fileSize: bigint("file_size", { mode: "number" }),
  documentHash: text("document_hash"),
  processingStatus: text("processing_status"),
  entityCount: integer("entity_count"),
  redactionCount: integer("redaction_count"),
  storageMode: text("storage_mode"),
  createdAt,
  updatedAt,
});

// ---- new additive tables (metadata only) ----

export const privacyPolicies = pgTable(
  "privacy_policies",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    policyName: text("policy_name").notNull(),
    policyConfiguration: jsonb("policy_configuration").notNull().default(sql`'{}'::jsonb`),
    policyVersion: integer("policy_version").notNull().default(1),
    enabled: boolean("enabled").notNull().default(true),
    createdAt,
    updatedAt,
  },
  (t) => [index("idx_privacy_policies_user").on(t.userId), unique("privacy_policies_user_name_version").on(t.userId, t.policyName, t.policyVersion)],
);

export const redactionSessions = pgTable(
  "redaction_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    documentId: text("document_id"),
    entityCount: integer("entity_count").notNull().default(0),
    redactionCount: integer("redaction_count").notNull().default(0),
    redactionPolicyVersion: integer("redaction_policy_version").notNull().default(1),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [index("idx_redaction_sessions_user").on(t.userId), index("idx_redaction_sessions_doc").on(t.documentId)],
);

export const benchmarkRuns = pgTable(
  "benchmark_runs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    benchmarkType: text("benchmark_type").notNull(),
    inferenceMode: text("inference_mode").notNull(),
    modelName: text("model_name").notNull(),
    durationMs: integer("duration_ms"),
    measuredAccuracy: integer("measured_accuracy"), // store basis-points; NULL if not measured
    datasetIdentifier: text("dataset_identifier"),
    isSynthetic: boolean("is_synthetic").notNull().default(true),
    createdAt,
  },
  (t) => [index("idx_benchmark_runs_user").on(t.userId), check("benchmark_accuracy_range", sql`measured_accuracy IS NULL OR (measured_accuracy >= 0 AND measured_accuracy <= 10000)`)],
);

export const storageBackups = pgTable(
  "storage_backups",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    backupVersion: integer("backup_version").notNull(),
    encryptionAlgorithm: text("encryption_algorithm").notNull().default("AES-256-GCM"),
    backupSize: bigint("backup_size", { mode: "number" }).notNull().default(0),
    createdAt,
  },
  (t) => [index("idx_storage_backups_user").on(t.userId)],
);

export const syncEvents = pgTable(
  "sync_events",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    destination: text("destination").notNull(), // 'postgres' | 'firestore'
    eventType: text("event_type").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    syncStatus: text("sync_status").notNull().default("pending"),
    retryCount: integer("retry_count").notNull().default(0),
    lastErrorCode: text("last_error_code"),
    createdAt,
    updatedAt,
  },
  (t) => [
    unique("sync_events_idempotency").on(t.userId, t.idempotencyKey),
    index("idx_sync_events_user_status").on(t.userId, t.syncStatus),
    check("sync_status_valid", sql`sync_status IN ('pending','inflight','synced','failed','dead_letter')`),
    check("sync_destination_valid", sql`destination IN ('postgres','firestore')`),
  ],
);

export const userPreferences = pgTable(
  "user_preferences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    preferenceKey: text("preference_key").notNull(),
    preferenceValue: jsonb("preference_value"),
    updatedAt,
  },
  (t) => [unique("user_preferences_user_key").on(t.userId, t.preferenceKey)],
);
