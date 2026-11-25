import type { AuditCreateInput } from "../validators/audit";

export interface AuditRecord extends AuditCreateInput {
  userId: string;
}
