import type { Request, Response } from "express";
import { approvalsService } from "../services/approvalsService";
import { fail, ok, pageLimit, parseStrict, ApprovalConsume, ApprovalCreate, ApprovalPatch } from "../validators";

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

/** Second enforcement boundary: verify hash/revision/expiry and consume the nonce. */
export async function consume(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(ApprovalConsume, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  const result = await approvalsService.consume(String(req.uid), String(req.params.id), parsed.value);
  if (!result.ok) {
    const code = `approval_${result.reason}`;
    res.status(409).json({ ok: false, error: { code, message: "Approval could not be verified." } });
    return;
  }
  res.json(ok({ consumed: true }));
}

export async function list(req: Request, res: Response): Promise<void> {
  res.json(ok(await approvalsService.list(String(req.uid), pageLimit(req.query.limit))));
}
