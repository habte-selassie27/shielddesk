// frontend/src/inference/approvalLock.ts
/**
 * Per-approval serialization for the pre-dispatch window.
 *
 * `verifyApproval`, the backend verifier and the App Check probe are all async,
 * so two concurrent runs could both pass the "is it used?" check before either
 * claimed the approval — the second then dispatched as well. This FIFO mutex
 * guarantees exactly one caller at a time reaches the claim; queued callers see
 * the approval as used and are blocked (INV-13).
 *
 * Scope: in-process only. Separate browser tabs cannot share this lock; when the
 * backend verifier is enabled it consumes the approval server-side instead.
 */

const tails = new Map<string, Promise<void>>();

export interface ApprovalGate {
  release(): void;
}

/**
 * Wait for any in-flight holder of `id`, then take the gate. Always `release()`
 * in a `finally` — a leaked gate blocks every later attempt for that approval.
 */
export async function acquireApprovalGate(id: string): Promise<ApprovalGate> {
  const previous = tails.get(id) ?? Promise.resolve();
  let resolveCurrent!: () => void;
  const current = new Promise<void>((resolve) => {
    resolveCurrent = resolve;
  });
  const tail = previous.then(() => current);
  tails.set(id, tail);
  await previous;

  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      resolveCurrent();
      // Drop the entry only when no later caller queued behind us, so the map
      // cannot grow one entry per approval id forever.
      if (tails.get(id) === tail) tails.delete(id);
    },
  };
}

/** Test-only: drop every queued gate between cases. */
export function resetApprovalGates(): void {
  tails.clear();
}
