// backend/src/middleware/error.ts — generic codes only, never request content.
import type { NextFunction, Request, Response } from "express";
import { fail } from "../validators";

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  void error;
  void _next;
  res.status(500).json(fail("unknown"));
}
