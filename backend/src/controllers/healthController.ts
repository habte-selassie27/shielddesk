import type { Request, Response } from "express";

const VERSION = "0.2.0";

/** Liveness only — no data access, no token required. */
export async function health(_req: Request, res: Response): Promise<void> {
  res.json({ ok: true, version: VERSION });
}
