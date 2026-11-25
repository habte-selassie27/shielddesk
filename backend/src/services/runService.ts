// backend/src/services/runService.ts
import { runRepository } from "../repositories/runRepository";
import type { NewRunInput } from "../models/documentModel";

export const runService = {
  async create(input: NewRunInput): Promise<string> {
    return runRepository.insert(input);
  },
  async list(uid?: string) {
    return runRepository.list(uid);
  },
  async remove(id: string): Promise<boolean> {
    return runRepository.delete(id);
  },
};
