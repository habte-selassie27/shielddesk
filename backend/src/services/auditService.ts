import { auditRepo } from "../repositories/auditRepo";
import type { AuditCreateInput } from "../validators";

export const auditService = {
  async create(userId: string, input: AuditCreateInput) {
    return auditRepo.insert(userId, input);
  },
  list(userId: string, limit: number, cursor?: string, kind?: string) {
    return auditRepo.list(userId, limit, cursor, kind);
  },
};
