import { z } from "zod";
import { short, smallMeta } from "./common";

export const AuditKinds = [
  "doc_created", "doc_edited", "scan_completed", "redaction_toggled", "payload_built",
  "approval_created", "approval_expired", "approval_revoked", "cloud_run", "local_run",
  "blocked_transmission", "untrusted_run", "secret_unlock_confirmed", "data_cleared",
  "export_created", "capability_checked",
  "scan", "redaction", "approval", "blocked", "inference", "document", "policy", "sync", "data",
  "request-created", "scan-completed", "sanitized", "policy-decision", "approval-recorded",
  "inference-started", "source-observed", "cloud-fallback", "result-delivered",
] as const;

export const AuditCreate = z.object({
  id: short,
  kind: z.enum(AuditKinds),
  at: z.number().int().positive(),
  docRef: short.optional(),
  runRef: short.optional(),
  meta: smallMeta,
}).strict();

export type AuditCreateInput = z.infer<typeof AuditCreate>;
