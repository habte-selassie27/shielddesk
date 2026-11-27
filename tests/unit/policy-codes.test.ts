import { describe, it, expect } from "vitest";
import {
  POLICIES, POLICY_CODES, decidePolicy, allowedModes,
  type PolicyCode,
} from "@/src/domain/policy";

describe("POLICY A–D (master prompt §5)", () => {
  it("exposes four literal, documented policies", () => {
    const codes = POLICIES.map((p) => p.code).sort().join("");
    expect(codes).toBe("ABCD");
    for (const code of Object.keys(POLICY_CODES) as PolicyCode[]) {
      expect(POLICIES.some((p) => p.code === code && p.id === POLICY_CODES[code])).toBe(true);
      expect(POLICIES.find((p) => p.code === code)?.description).toContain(`POLICY ${code}`);
    }
  });

  it("A never allows a cloud mode", () => {
    const policy = POLICY_CODES.A;
    expect(allowedModes(policy)).toEqual(["only_on_device"]);
    expect(decidePolicy({ policy, originalPresent: true, sanitized: false, approved: false }).allow).toBe(false);
    expect(decidePolicy({ policy, originalPresent: false, sanitized: true, approved: true }).allow).toBe(true);
  });

  it("B requires a sanitized payload", () => {
    const policy = POLICY_CODES.B;
    expect(decidePolicy({ policy, originalPresent: false, sanitized: false, approved: true }).allow).toBe(false);
    expect(decidePolicy({ policy, originalPresent: false, sanitized: true, approved: true }).allow).toBe(true);
  });

  it("C blocks cloud while any sensitive finding is unresolved", () => {
    const policy = POLICY_CODES.C;
    expect(allowedModes(policy)).not.toContain("prefer_on_device");
    const blocked = decidePolicy({ policy, originalPresent: false, sanitized: true, approved: true, findingsCount: 2 });
    expect(blocked).toMatchObject({ allow: false, requiresApproval: true });
    expect(blocked.reason).toContain("POLICY C");
    expect(decidePolicy({ policy, originalPresent: false, sanitized: true, approved: true, findingsCount: 0 }).allow).toBe(true);
  });

  it("D requires explicit approval for every cloud transmission", () => {
    const policy = POLICY_CODES.D;
    expect(decidePolicy({ policy, originalPresent: false, sanitized: true, approved: false }).allow).toBe(false);
    expect(decidePolicy({ policy, originalPresent: false, sanitized: true, approved: true }).allow).toBe(true);
  });
});
