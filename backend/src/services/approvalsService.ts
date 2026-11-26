import { approvalsRepo } from "../repositories/approvalsRepo";
import type { ApprovalConsumeInput, ApprovalCreateInput, ApprovalPatchInput } from "../validators";

export const approvalsService = {
  async create(userId: string, input: ApprovalCreateInput) {
    return approvalsRepo.insert(userId, input);
  },
  async patch(userId: string, id: string, patch: ApprovalPatchInput) {
    return approvalsRepo.patch(userId, id, patch);
  },
  async consume(userId: string, id: string, input: ApprovalConsumeInput) {
    return approvalsRepo.consume(userId, id, input);
  },
  async list(userId: string, limit: number) {
    return approvalsRepo.list(userId, limit);
  },
};
