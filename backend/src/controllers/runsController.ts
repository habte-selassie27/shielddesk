import type { Request, Response } from "express";
import { runsService } from "../services/runsService";
import { summaryService } from "../services/summaryService";
import { fail, ok, pageLimit, parseStrict, RunCreate } from "../validators";

export async function create(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(RunCreate, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  const result = await runsService.create(String(req.uid), parsed.value);
  if (result === "duplicate") { res.status(409).json(fail("duplicate")); return; }
  res.status(201).json(ok({ id: parsed.value.id }));
}

export async function list(req: Request, res: Response): Promise<void> {
  const limit = pageLimit(req.query.limit);
  const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
  const source = typeof req.query.source === "string" ? req.query.source : undefined;
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  res.json(ok(await runsService.list(String(req.uid), limit, cursor, source, status)));
}

export async function summary(req: Request, res: Response): Promise<void> {
  res.json(ok(await summaryService.get(String(req.uid))));
}

export async function remove(req: Request, res: Response): Promise<void> {
  const removed = await runsService.remove(String(req.uid), String(req.params.id));
  if (!removed) { res.status(404).json(fail("not_found")); return; }
  res.json(ok({ removed: true }));
}
