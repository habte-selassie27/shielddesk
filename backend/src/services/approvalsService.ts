import { approvalsRepo } from "../repositories/approvalsRepo";
import type { ApprovalCreateInput, ApprovalPatchInput } from "../validators";

export const approvalsService = {
  async create(userId: string, input: ApprovalCreateInput) {
    return approvalsRepo.insert(userId, input);
  },
  async patch(userId: string, id: string, patch: ApprovalPatchInput) {
    return approvalsRepo.patch(userId, id, patch);
  },
  async list(userId: string, limit: number) {
    return approvalsRepo.list(userId, limit);
  },
};
