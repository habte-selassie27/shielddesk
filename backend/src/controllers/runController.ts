// backend/src/controllers/runController.ts
import type { Request, Response } from "express";
import { runService } from "../services/runService";

export async function listRuns(req: Request, res: Response): Promise<void> {
  const runs = await runService.list(req.uid);
  res.json({ ok: true, data: runs });
}

export async function createRun(req: Request, res: Response): Promise<void> {
  const body = req.body as Record<string, unknown>;
  // Strict allowlist: raw text and unknown fields are rejected (INV-04).
  const allowed = new Set([
    "id", "policy", "observedMode", "status", "durationMs", "latencyMs", "createdAt",
    "requestedMode", "observedSource", "payloadHash", "inputChars", "outputChars", "errorCode",
  ]);
  if (Object.keys(body ?? {}).some((key) => !allowed.has(key))) {
    res.status(400).json({ ok: false, error: "invalid_payload" });
    return;
  }
  const { id, policy, observedMode, status, durationMs, createdAt } = body ?? {};
  if (typeof id !== "string" || typeof policy !== "string" || typeof observedMode !== "string" || typeof status !== "string" || typeof createdAt !== "number") {
    res.status(400).json({ error: "invalid_payload" });
    return;
  }
  const runId = await runService.create({
    id, userId: req.uid ?? null, policy, observedMode, status, createdAt,
    durationMs: durationMs == null ? null : Number(durationMs),
    latencyMs: body.latencyMs == null ? null : Number(body.latencyMs),
    requestedMode: typeof body.requestedMode === "string" ? body.requestedMode : null,
    observedSource: typeof body.observedSource === "string" ? body.observedSource : null,
    payloadHash: typeof body.payloadHash === "string" ? body.payloadHash : null,
    inputChars: typeof body.inputChars === "number" ? body.inputChars : null,
    outputChars: typeof body.outputChars === "number" ? body.outputChars : null,
    errorCode: typeof body.errorCode === "string" ? body.errorCode : null,
  });
  res.status(200).json({ ok: true, id: runId });
}

export async function deleteRun(req: Request, res: Response): Promise<void> {
  const ok = await runService.remove(String(req.params.id));
  res.json({ ok });
}
