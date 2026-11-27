import { describe, it, expect } from "vitest";
import { resolveDelivery } from "@/src/lib/sync/syncConflictResolver";

describe("sync conflict resolution", () => {
  it("treats success and duplicate as synced", () => {
    expect(resolveDelivery({ ok: true }, 0).action).toBe("synced");
    expect(resolveDelivery({ ok: false, duplicate: true }, 0).action).toBe("synced");
  });

  it("retries retryable failures", () => {
    expect(resolveDelivery({ ok: false, retryable: true, code: "network_error" }, 0).action).toBe("retry");
  });

  it("dead-letters permanent failures", () => {
    expect(resolveDelivery({ ok: false, retryable: false, code: "invalid_payload" }, 0).action).toBe("dead_letter");
  });
});
