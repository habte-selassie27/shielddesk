// backend/src/repositories/documentRepository.ts
import { query } from "../db";
import type { DocumentMetaRecord, NewDocumentMetaInput } from "../models/documentModel";

export const documentRepository = {
  async list(): Promise<DocumentMetaRecord[]> {
    const res = await query(
      "SELECT id, title_hash AS \"titleHash\", revision, chars_original AS \"charsOriginal\", created_at AS \"createdAt\", updated_at AS \"updatedAt\" FROM documents_meta ORDER BY updated_at DESC LIMIT 100",
    );
    return res.rows as DocumentMetaRecord[];
  },
  async create(input: NewDocumentMetaInput): Promise<string> {
    const res = await query(
      `INSERT INTO documents_meta (id, title_hash, revision, chars_original, updated_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO UPDATE SET title_hash=EXCLUDED.title_hash, revision=EXCLUDED.revision,
         chars_original=EXCLUDED.chars_original, updated_at=EXCLUDED.updated_at
       RETURNING id`,
      [input.id, input.titleHash, input.revision, input.charsOriginal, input.updatedAt, input.createdAt],
    );
    return (res.rows[0] as { id: string }).id;
  },
  async delete(id: string): Promise<boolean> {
    const res = await query("DELETE FROM documents_meta WHERE id=$1", [id]);
    return (res.rowCount ?? 0) > 0;
  },
};
