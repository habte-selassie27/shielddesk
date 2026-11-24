import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("backend metadata boundary (INV-04)", () => {
  const schema = readFileSync(resolve(process.cwd(), "backend/server/schema.sql"), "utf8");

  it("has no raw-text or title columns", () => {
    expect(schema).not.toMatch(/^\s*text\s+/im);
    expect(schema).not.toMatch(/^\s*title\s+/im);
    expect(schema).toContain("title_hash");
    expect(schema).toContain("chars_original");
  });

  it("has no placeholder-map table", () => {
    expect(schema).not.toMatch(/CREATE TABLE[^\n]*placeholder/i);
  });
});
