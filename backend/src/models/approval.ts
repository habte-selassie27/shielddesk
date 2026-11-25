import type { ApprovalCreateInput, ApprovalPatchInput } from "../validators/approval";

export interface ApprovalRecord extends ApprovalCreateInput {
  userId: string;
  usedAt?: number | null;
  revokedAt?: number | null;
}

export type ApprovalPatch = ApprovalPatchInput;
