import { describe, it, expect } from "vitest";
import { appFailure, extractTimeoutDetail, toErrorCode } from "@/src/inference/errors";

describe("timeout diagnostic detail (INV-03 safe)", () => {
  it("extracts a well-formed adapter timeout detail", () => {
    expect(extractTimeoutDetail(new Error("timeout during on_device_request after 20000ms"))).toBe(
      "timeout during on_device_request after 20000ms",
    );
    expect(extractTimeoutDetail(new Error("timeout during cloud_request after 30000ms"))).toBe(
      "timeout during cloud_request after 30000ms",
    );
  });

  it("rejects malformed / content-bearing messages", () => {
    expect(extractTimeoutDetail(new Error("timeout"))).toBeUndefined();
    expect(extractTimeoutDetail(new Error("timeout during on_device_request after 20000ms extra"))).toBeUndefined();
    // A message that tried to carry document content must not pass.
    expect(extractTimeoutDetail(new Error("timeout during on_device_request after 20000ms: secret value"))).toBeUndefined();
    expect(extractTimeoutDetail("not an error")).toBeUndefined();
    expect(extractTimeoutDetail(null)).toBeUndefined();
  });

  it("keeps the public error code as timeout", () => {
    expect(toErrorCode(new Error("timeout during on_device_request after 20000ms"))).toBe("timeout");
  });

  it("surfaces the detail in the user-facing message", () => {
    const detail = extractTimeoutDetail(new Error("timeout during cloud_request after 30000ms"));
    const failure = appFailure("timeout", false, detail);
    expect(failure.code).toBe("timeout");
    expect(failure.message).toContain("timeout during cloud_request after 30000ms");
  });

  it("omits detail when none is provided", () => {
    const failure = appFailure("timeout");
    expect(failure.message).toBe("The request timed out. Nothing was changed. Approve again to retry.");
  });
});
