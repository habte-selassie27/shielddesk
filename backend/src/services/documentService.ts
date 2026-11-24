// backend/src/services/documentService.ts
import { documentRepository } from "../repositories/documentRepository";
import type { NewDocumentMetaInput } from "../models/documentModel";

export const documentService = {
  async create(input: NewDocumentMetaInput): Promise<string> {
    return documentRepository.create(input);
  },
  async list() {
    return documentRepository.list();
  },
  async remove(id: string): Promise<boolean> {
    return documentRepository.delete(id);
  },
};
