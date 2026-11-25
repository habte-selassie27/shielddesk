import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

/** Request id + route/status/latency logging. Bodies are never logged (INV-03). */
export function requestId(req: Request, res: Response, next: NextFunction): void {
  const started = Date.now();
  req.requestId = typeof req.headers["x-request-id"] === "string"
    ? req.headers["x-request-id"].slice(0, 80)
    : randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  res.on("finish", () => {
    const seconds = Math.max(0, Date.now() - started);
    process.stdout.write(`${req.requestId} ${req.method} ${req.route?.path ?? req.path} ${res.statusCode} ${seconds}ms\n`);
  });
  next();
}
