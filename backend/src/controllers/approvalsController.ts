import type { Request, Response } from "express";
import { approvalsService } from "../services/approvalsService";
import { fail, ok, pageLimit, parseStrict, ApprovalCreate, ApprovalPatch } from "../validators";

export async function create(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(ApprovalCreate, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  const result = await approvalsService.create(String(req.uid), parsed.value);
  if (result === "duplicate") { res.status(409).json(fail("duplicate")); return; }
  res.status(201).json(ok({ id: parsed.value.id }));
}

export async function patch(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(ApprovalPatch, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  const updated = await approvalsService.patch(String(req.uid), String(req.params.id), parsed.value);
  if (!updated) { res.status(404).json(fail("not_found")); return; }
  res.json(ok({ id: String(req.params.id) }));
}

export async function list(req: Request, res: Response): Promise<void> {
  res.json(ok(await approvalsService.list(String(req.uid), pageLimit(req.query.limit))));
}
