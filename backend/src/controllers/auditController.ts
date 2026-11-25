import type { Request, Response } from "express";
import { auditService } from "../services/auditService";
import { fail, ok, pageLimit, parseStrict, AuditCreate } from "../validators";

export async function create(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(AuditCreate, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  const result = await auditService.create(String(req.uid), parsed.value);
  if (result === "duplicate") { res.status(409).json(fail("duplicate")); return; }
  res.status(201).json(ok({ id: parsed.value.id }));
}

export async function list(req: Request, res: Response): Promise<void> {
  const limit = pageLimit(req.query.limit);
  const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
  const kind = typeof req.query.kind === "string" ? req.query.kind : undefined;
  res.json(ok(await auditService.list(String(req.uid), limit, cursor, kind)));
}
