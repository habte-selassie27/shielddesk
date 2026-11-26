import { z } from "zod";
import { hex64, short } from "./common";

export const ApprovalCreate = z.object({
  id: short,
  documentId: short,
  documentRevision: z.number().int().min(0),
  payloadHash: hex64,
  createdAt: z.number().int().min(0),
  expiresAt: z.number().int().min(0),
}).strict();

export const ApprovalPatch = z.object({
  usedAt: z.number().int().min(0).optional(),
  revokedAt: z.number().int().min(0).optional(),
}).strict().refine((v) => v.usedAt !== undefined || v.revokedAt !== undefined, {
  message: "nothing to update",
});

export type ApprovalCreateInput = z.infer<typeof ApprovalCreate>;
export const ApprovalConsume = z.object({
  payloadHash: hex64,
  documentRevision: z.number().int().min(0),
  at: z.number().int().min(0),
}).strict();

export type ApprovalPatchInput = z.infer<typeof ApprovalPatch>;
export type ApprovalConsumeInput = z.infer<typeof ApprovalConsume>;
