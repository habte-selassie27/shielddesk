// backend/src/controllers/healthController.ts
import type { Request, Response } from "express";
import { documentService } from "../services/documentService";

const SHA256 = /^[a-f0-9]{64}$/;

export async function health(_req: Request, res: Response): Promise<void> {
  try {
    await documentService.list();
    res.json({ ok: true });
  } catch {
    res.status(500).json({ ok: false, error: "db_error" });
  }
}

export async function listDocuments(_req: Request, res: Response): Promise<void> {
  res.json({ documents: await documentService.list() });
}

/** Accepts only a title hash, never a title or raw text. */
export async function createDocument(req: Request, res: Response): Promise<void> {
  const body = req.body as Record<string, unknown>;
  const { id, titleHash, revision, charsOriginal } = body ?? {};
  if (
    typeof id !== "string" || id.length < 8 || id.length > 80 ||
    typeof titleHash !== "string" || !SHA256.test(titleHash) ||
    typeof revision !== "number" || !Number.isInteger(revision) || revision < 0 ||
    typeof charsOriginal !== "number" || !Number.isInteger(charsOriginal) || charsOriginal < 0
  ) {
    res.status(400).json({ ok: false, error: "invalid_payload" });
    return;
  }
  if ("text" in body || "title" in body) {
    res.status(400).json({ ok: false, error: "raw_text_rejected" });
    return;
  }
  const docId = await documentService.create({
    id,
    titleHash,
    revision,
    charsOriginal,
    updatedAt: Date.now(),
    createdAt: Date.now(),
  });
  res.status(200).json({ ok: true, id: docId });
}

export async function deleteDocument(req: Request, res: Response): Promise<void> {
  res.json({ ok: await documentService.remove(String(req.params.id)) });
}
