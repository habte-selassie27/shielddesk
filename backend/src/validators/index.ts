// backend/src/validators/index.ts — re-exports for compatibility with existing imports.
export * from "./common";
export * from "./run";
export * from "./audit";
export * from "./approval";
export * from "./persistence";

import type { ZodType } from "zod";

/** Shared validation helper: returns a safe error code, never the rejected value. */
export function parseStrict<T>(schema: ZodType<T>, body: unknown): { ok: true; value: T } | { ok: false; error: string } {
  const result = schema.safeParse(body);
  return result.success ? { ok: true, value: result.data } : { ok: false, error: "invalid_payload" };
}
