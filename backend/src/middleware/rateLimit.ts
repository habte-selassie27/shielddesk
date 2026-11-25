import type { NextFunction, Request, Response } from "express";
import { config } from "../config";

const buckets = new Map<string, number[]>();

/** Fixed-window rate limit per uid (when authenticated) or IP. */
export function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.uid ?? req.ip ?? "unknown";
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= config.rateLimitPerMinute) {
    res.status(429).json({ ok: false, error: "quota" });
    return;
  }
  hits.push(now);
  buckets.set(key, hits);
  next();
}

/** Test helper: clears all in-memory buckets. */
export function resetRateLimit(): void {
  buckets.clear();
}
