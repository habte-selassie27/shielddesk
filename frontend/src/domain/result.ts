// src/domain/result.ts
// Explicit result type; the domain layer does not use thrown control flow.

export interface AppError {
  code: string;
  message: string;
  recoverable: boolean;
}

export type Ok<T> = { ok: true; value: T };
export type Err<E = AppError> = { ok: false; error: E };
export type Result<T, E = AppError> = Ok<T> | Err<E>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
export const err = <E>(error: E): Err<E> => ({ ok: false, error });
