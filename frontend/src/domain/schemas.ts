// src/domain/schemas.ts
import { z } from "zod";

export const RunSchema = z.object({
  id: z.string(),
  policy: z.enum(["local-only", "approved-hybrid"]),
  observedMode: z.enum(["local", "cloud", "unknown"]),
  status: z.enum(["pending", "completed", "blocked", "failed"]),
  durationMs: z.number().int().nonnegative().optional(),
  createdAt: z.number(),
  requestedMode: z
    .enum(["only_on_device", "prefer_on_device", "only_in_cloud", "prefer_in_cloud"])
    .optional(),
  inferenceSource: z.string().optional(),
  redactionCount: z.number().int().nonnegative().optional(),
  payloadHash: z.string().optional(),
});

export const FindingSchema = z.object({
  id: z.string(),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  category: z.string(),
  replacement: z.string(),
  source: z.enum(["rule", "model", "manual"]),
  accepted: z.boolean().optional(),
  confidence: z.enum(["high", "medium", "low"]).optional(),
  reason: z.string().optional(),
});

export const ModelFindingSchema = z.object({
  category: z.enum([
    "name",
    "address",
    "medical",
    "secret",
    "identifier",
    "finance",
    "email",
    "phone",
    "iban",
    "card",
  ]),
  text: z.string().min(1).max(400),
  reason: z.string().max(300).optional(),
});

export const ModelFindingListSchema = z.object({
  findings: z.array(ModelFindingSchema).max(60),
});

export type ModelFinding = z.infer<typeof ModelFindingSchema>;

export const AuditEventSchema = z.object({
  id: z.string(),
  type: z.enum(["scan", "redaction", "approval", "blocked", "inference", "document", "policy", "sync", "data"]),
  severity: z.enum(["info", "success", "warning", "danger"]),
  message: z.string().max(300),
  at: z.number(),
  documentId: z.string().optional(),
  meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});
