import { runsRepo } from "../repositories/runsRepo";
import { usersRepo } from "../repositories/usersRepo";

export const summaryService = {
  async get(userId: string) {
    return runsRepo.summary(userId);
  },
  async deleteAll(userId: string) {
    return usersRepo.remove(userId);
  },
};
