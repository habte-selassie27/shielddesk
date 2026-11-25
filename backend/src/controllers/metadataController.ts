// backend/src/controllers/metadataController.ts
// Metadata-only endpoints. Controllers contain no SQL and no business rules.

import type { Request, Response } from "express";
import { metadataRepository } from "../repositories/metadataRepository";
import { parseStrict, AuditCreate, ApprovalCreate } from "../validators";

export async function summary(_req: Request, res: Response): Promise<void> {
  res.json({ ok: true, data: await metadataRepository.summary(String(_req.uid)) });
}

export async function createAudit(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(AuditCreate, req.body);
  if (!parsed.ok) {
    res.status(400).json({ ok: false, error: parsed.error });
    return;
  }
  await metadataRepository.appendAudit(String(req.uid), parsed.value);
  res.status(200).json({ ok: true, id: parsed.value.id });
}

export async function listAudit(req: Request, res: Response): Promise<void> {
  const rawLimit = Number(req.query.limit ?? 100);
  const limit = Number.isFinite(rawLimit) ? rawLimit : 100;
  res.json({ ok: true, data: await metadataRepository.listAudit(String(req.uid), limit) });
}

export async function createApproval(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(ApprovalCreate, req.body);
  if (!parsed.ok) {
    res.status(400).json({ ok: false, error: parsed.error });
    return;
  }
  await metadataRepository.recordApproval(String(req.uid), parsed.value);
  res.status(200).json({ ok: true, id: parsed.value.id });
}

export async function listApprovals(req: Request, res: Response): Promise<void> {
  res.json({ ok: true, data: await metadataRepository.listApprovals(String(req.uid), 100) });
}

export async function deleteMe(req: Request, res: Response): Promise<void> {
  const removed = await metadataRepository.deleteUser(String(req.uid));
  res.json({ ok: true, data: { removed } });
}
