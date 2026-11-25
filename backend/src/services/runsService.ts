import { runsRepo } from "../repositories/runsRepo";
import type { RunCreateInput } from "../validators";

export const runsService = {
  async create(userId: string, input: RunCreateInput) {
    return runsRepo.insert(userId, input);
  },
  list(userId: string, limit: number, cursor?: string, source?: string, status?: string) {
    return runsRepo.list(userId, limit, cursor, source, status);
  },
  async remove(userId: string, id: string) {
    return runsRepo.remove(userId, id);
  },
};
