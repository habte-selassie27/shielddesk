// src/inference/timeout.ts
// Bounded inference calls. A hung model request must never stall the app (Backend.md 3.8).
// The timeout error carries no SDK text, so errors.ts can map it without leaking content.

/**
 * Reject with a stable `timeout` error after `ms`, or when `externalSignal` aborts.
 * Pass `controller` when the SDK call can be aborted; it is aborted on timeout.
 */
export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  externalSignal?: AbortSignal,
  controller?: AbortController,
): Promise<T> {
  if (externalSignal?.aborted) return Promise.reject(new Error("aborted"));
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      externalSignal?.removeEventListener?.("abort", onAbort);
      controller?.abort();
      reject(new Error("timeout"));
    }, Math.max(1, ms));

    function onAbort(): void {
      clearTimeout(timer);
      reject(new Error("aborted"));
    }
    externalSignal?.addEventListener?.("abort", onAbort, { once: true });

    promise.then(
      (value) => {
        clearTimeout(timer);
        externalSignal?.removeEventListener?.("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        externalSignal?.removeEventListener?.("abort", onAbort);
        reject(error);
      },
    );
  });
}
