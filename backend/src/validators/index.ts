// backend/src/validators/index.ts
// Strict zod schemas. Unknown fields are rejected, so raw text has no way in (INV-04).

import { z } from "zod";

const hex64 = z.string().regex(/^[a-f0-9]{64}$/);
const short = z.string().min(8).max(80);
const smallMeta = z.record(z.string().max(64), z.union([
  z.string().max(64), z.number(), z.boolean(), z.null(),
])).refine((meta) => Object.keys(meta).length <= 20, { message: "too many meta fields" });

export const RunCreate = z.object({
  id: short,
  documentId: short.optional(),
  task: z.enum(["local_scan_assist", "local_summary", "cloud_analysis", "playground"]),
  requestedMode: z.enum(["only_on_device", "prefer_on_device", "prefer_in_cloud", "only_in_cloud"]),
  observedSource: z.enum(["ON_DEVICE", "IN_CLOUD", "UNKNOWN"]),
  model: z.string().max(80),
  status: z.enum(["succeeded", "failed", "blocked", "untrusted"]),
  latencyMs: z.number().int().min(0).max(120_000).optional(),
  payloadHash: hex64.optional(),
  inputChars: z.number().int().min(0).max(1_000_000),
  outputChars: z.number().int().min(0).max(1_000_000).optional(),
  errorCode: z.string().max(60).optional(),
}).strict();

export const DocumentCreate = z.object({
  id: short,
  titleHash: hex64,
  revision: z.number().int().min(0),
  charsOriginal: z.number().int().min(0),
}).strict();

export const AuditCreate = z.object({
  id: short,
  kind: z.string().min(3).max(60),
  at: z.number().int().min(0),
  documentId: short.optional(),
  runId: short.optional(),
  meta: smallMeta,
}).strict();

export const ApprovalCreate = z.object({
  id: short,
  documentId: short,
  documentRevision: z.number().int().min(0),
  payloadHash: hex64,
  createdAt: z.number().int().min(0),
  expiresAt: z.number().int().min(0),
}).strict();

export type RunCreateInput = z.infer<typeof RunCreate>;
export type DocumentCreateInput = z.infer<typeof DocumentCreate>;
export type AuditCreateInput = z.infer<typeof AuditCreate>;
export type ApprovalCreateInput = z.infer<typeof ApprovalCreate>;

/** Shared validation helper: returns a safe error code, never the rejected value. */
export function parseStrict<T>(schema: z.ZodType<T>, body: unknown): { ok: true; value: T } | { ok: false; error: string } {
  const result = schema.safeParse(body);
  return result.success ? { ok: true, value: result.data } : { ok: false, error: "invalid_payload" };
}
