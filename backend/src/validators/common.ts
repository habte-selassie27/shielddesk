// backend/src/validators/common.ts
import { z } from "zod";

export const hex64 = z.string().regex(/^[a-f0-9]{64}$/);
export const short = z.string().min(8).max(80);
export const smallMeta = z.record(z.string().max(40), z.union([
  z.string().max(64), z.number(), z.boolean(), z.null(),
])).refine((meta) => Object.keys(meta).length <= 12, { message: "too many meta fields" });

/** Cursor = base64 of (createdAt, id). Never contains document data. */
export function encodeCursor(createdAt: number, id: string): string {
  return Buffer.from(`${createdAt}:${id}`, "utf8").toString("base64url");
}

export function decodeCursor(cursor?: string): { createdAt: number; id: string } | null {
  if (!cursor) return null;
  try {
    const raw = Buffer.from(cursor, "base64url").toString("utf8");
    const match = /^(\d{1,16}):([A-Za-z0-9_-]{8,80})$/.exec(raw);
    return match ? { createdAt: Number(match[1]), id: match[2] } : null;
  } catch {
    return null;
  }
}

export function pageLimit(raw: unknown): number {
  const n = Number(raw ?? 50);
  return Number.isFinite(n) ? Math.min(Math.max(Math.trunc(n), 1), 200) : 50;
}

/** Fixed error messages. Input is never echoed (INV-03). */
export const ErrorMessages: Record<string, string> = {
  invalid_payload: "The request body is invalid.",
  duplicate: "A record with this id already exists.",
  not_found: "The requested record was not found.",
  app_check_failed: "App Check verification failed.",
  quota: "Rate limit reached.",
  unknown: "Something went wrong.",
};

export const ok = <T>(data: T): { ok: true; data: T } => ({ ok: true, data });
export const fail = (code: string): { ok: false; error: { code: string; message: string } } => ({
  ok: false,
  error: { code, message: ErrorMessages[code] ?? ErrorMessages.unknown },
});
