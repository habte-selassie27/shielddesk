import type { Request, Response } from "express";
import { persistenceService } from "../services/persistenceService";
import {
  fail, ok, pageLimit, parseStrict,
  PrivacyPolicyCreate, RedactionSessionCreate, BenchmarkRunCreate, StorageBackupCreate,
  SyncEventCreate, SyncEventPatch, UserPreferenceCreate,
} from "../validators";

function created(res: Response, result: "created" | "duplicate", id?: string): void {
  if (result === "duplicate") { res.status(409).json(fail("duplicate")); return; }
  res.status(201).json(ok({ id }));
}

export async function createPrivacyPolicy(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(PrivacyPolicyCreate, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  created(res, await persistenceService.privacyPolicies.create(String(req.uid), parsed.value), parsed.value.id);
}

export async function listPrivacyPolicies(req: Request, res: Response): Promise<void> {
  res.json(ok(await persistenceService.privacyPolicies.list(String(req.uid), pageLimit(req.query.limit))));
}

export async function createRedactionSession(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(RedactionSessionCreate, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  created(res, await persistenceService.redactionSessions.create(String(req.uid), parsed.value), parsed.value.id);
}

export async function listRedactionSessions(req: Request, res: Response): Promise<void> {
  res.json(ok(await persistenceService.redactionSessions.list(String(req.uid), pageLimit(req.query.limit))));
}

export async function createBenchmarkRun(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(BenchmarkRunCreate, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  created(res, await persistenceService.benchmarkRuns.create(String(req.uid), parsed.value), parsed.value.id);
}

export async function listBenchmarkRuns(req: Request, res: Response): Promise<void> {
  res.json(ok(await persistenceService.benchmarkRuns.list(String(req.uid), pageLimit(req.query.limit))));
}

export async function createStorageBackup(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(StorageBackupCreate, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  created(res, await persistenceService.storageBackups.create(String(req.uid), parsed.value), parsed.value.id);
}

export async function listStorageBackups(req: Request, res: Response): Promise<void> {
  res.json(ok(await persistenceService.storageBackups.list(String(req.uid), pageLimit(req.query.limit))));
}

export async function createSyncEvent(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(SyncEventCreate, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  const input = { ...parsed.value, id: parsed.value.id ?? `sync_${Date.now()}_${Math.random().toString(36).slice(2, 10)}` };
  const result = await persistenceService.syncEvents.create(String(req.uid), input);
  if (result === "duplicate") { res.status(409).json(fail("duplicate")); return; }
  res.status(201).json(ok({ id: input.id }));
}

export async function listSyncEvents(req: Request, res: Response): Promise<void> {
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  res.json(ok(await persistenceService.syncEvents.list(String(req.uid), pageLimit(req.query.limit), status)));
}

export async function patchSyncEvent(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(SyncEventPatch, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  const updated = await persistenceService.syncEvents.patch(String(req.uid), String(req.params.id), parsed.value);
  if (!updated) { res.status(404).json(fail("not_found")); return; }
  res.json(ok({ updated: true }));
}

export async function setUserPreference(req: Request, res: Response): Promise<void> {
  const parsed = parseStrict(UserPreferenceCreate, req.body);
  if (!parsed.ok) { res.status(400).json(fail(parsed.error)); return; }
  await persistenceService.userPreferences.set(String(req.uid), parsed.value);
  res.status(201).json(ok({ key: parsed.value.preferenceKey }));
}

export async function getUserPreference(req: Request, res: Response): Promise<void> {
  const value = await persistenceService.userPreferences.get(String(req.uid), String(req.params.key));
  if (!value) { res.status(404).json(fail("not_found")); return; }
  res.json(ok(value));
}

export async function listUserPreferences(req: Request, res: Response): Promise<void> {
  res.json(ok(await persistenceService.userPreferences.list(String(req.uid), pageLimit(req.query.limit))));
}
