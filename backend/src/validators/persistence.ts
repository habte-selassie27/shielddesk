import { z } from "zod";
import { short } from "./common";

export const PrivacyPolicyCreate = z.object({
  id: short,
  policyName: z.string().min(1).max(80),
  policyConfiguration: z.record(z.string().max(60), z.unknown()).default({}),
  policyVersion: z.number().int().min(1).max(100000).default(1),
  enabled: z.boolean().default(true),
}).strict();

export const RedactionSessionCreate = z.object({
  id: short,
  documentId: short.optional(),
  entityCount: z.number().int().min(0).max(1000000).default(0),
  redactionCount: z.number().int().min(0).max(1000000).default(0),
  redactionPolicyVersion: z.number().int().min(1).max(100000).default(1),
  completedAt: z.number().int().min(0).optional(),
}).strict();

export const BenchmarkRunCreate = z.object({
  id: short,
  benchmarkType: z.string().min(1).max(80),
  inferenceMode: z.enum(["only_on_device", "prefer_on_device", "prefer_in_cloud", "only_in_cloud"]),
  modelName: z.string().min(1).max(80),
  durationMs: z.number().int().min(0).max(120000).optional(),
  measuredAccuracy: z.number().int().min(0).max(10000).optional(),
  datasetIdentifier: z.string().max(120).optional(),
  isSynthetic: z.boolean().default(true),
}).strict();

export const StorageBackupCreate = z.object({
  id: short,
  backupVersion: z.number().int().min(1).max(100000),
  encryptionAlgorithm: z.string().min(1).max(40).default("AES-256-GCM"),
  backupSize: z.number().int().min(0).max(1000000000).default(0),
}).strict();

export const SyncEventCreate = z.object({
  id: short.optional(),
  entityType: z.string().min(1).max(40),
  entityId: short,
  destination: z.enum(["postgres", "firestore"]),
  eventType: z.string().min(1).max(60),
  idempotencyKey: z.string().min(1).max(120),
  syncStatus: z.enum(["pending", "inflight", "synced", "failed", "dead_letter"]).default("pending"),
  retryCount: z.number().int().min(0).max(1000).default(0),
  lastErrorCode: z.string().max(60).optional(),
}).strict();

export const SyncEventPatch = z.object({
  syncStatus: z.enum(["pending", "inflight", "synced", "failed", "dead_letter"]).optional(),
  retryCount: z.number().int().min(0).max(1000).optional(),
  lastErrorCode: z.string().max(60).optional(),
}).strict().refine((v) => Object.keys(v).length > 0, { message: "nothing to update" });

export const UserPreferenceCreate = z.object({
  preferenceKey: z.string().min(1).max(80),
  preferenceValue: z.unknown().optional(),
}).strict();

export type PrivacyPolicyCreateInput = z.infer<typeof PrivacyPolicyCreate>;
export type RedactionSessionCreateInput = z.infer<typeof RedactionSessionCreate>;
export type BenchmarkRunCreateInput = z.infer<typeof BenchmarkRunCreate>;
export type StorageBackupCreateInput = z.infer<typeof StorageBackupCreate>;
export type SyncEventCreateInput = z.infer<typeof SyncEventCreate>;
export type SyncEventPatchInput = z.infer<typeof SyncEventPatch>;
export type UserPreferenceCreateInput = z.infer<typeof UserPreferenceCreate>;
