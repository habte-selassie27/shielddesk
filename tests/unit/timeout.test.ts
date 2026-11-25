import { describe, it, expect, vi } from "vitest";
import { withTimeout } from "@/src/inference/timeout";
import { toErrorCode } from "@/src/inference/errors";

describe("withTimeout (inference timeouts)", () => {
  it("resolves with the original value when the promise finishes in time", async () => {
    await expect(withTimeout(Promise.resolve("ok"), 100)).resolves.toBe("ok");
  });

  it("rejects with a timeout error and aborts the signal", async () => {
    const controller = new AbortController();
    const pending = new Promise<string>(() => undefined);
    await expect(withTimeout(pending, 5, controller.signal, controller)).rejects.toThrow("timeout");
    expect(controller.signal.aborted).toBe(true);
  });

  it("maps the timeout error to the public error code", async () => {
    try {
      await withTimeout(new Promise<string>(() => undefined), 5);
      expect.unreachable("should have rejected");
    } catch (error) {
      expect(toErrorCode(error)).toBe("timeout");
    }
  });

  it("does not leave a timer keeping the process alive", async () => {
    const clear = vi.spyOn(globalThis, "clearTimeout");
    await withTimeout(Promise.resolve(1), 1_000);
    expect(clear).toHaveBeenCalled();
    clear.mockRestore();
  });
});
