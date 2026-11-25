// backend/src/middleware/appcheck.ts
// Verified with firebase-admin@13: getAppCheck().verifyToken(token).
import { getAppCheck } from "firebase-admin/app-check";
import type { NextFunction, Request, Response } from "express";
import { config } from "../config";
import { initAdmin } from "./auth";
import { fail } from "../validators";

export async function verifyAppCheck(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!config.requireAppCheck) { next(); return; }
  const header = req.headers["x-firebase-appcheck"];
  const token = typeof header === "string" ? header : null;
  if (!token) { res.status(403).json(fail("app_check_failed")); return; }
  try {
    await getAppCheck(initAdmin() ?? undefined).verifyToken(token);
    next();
  } catch {
    res.status(403).json(fail("app_check_failed"));
  }
}
