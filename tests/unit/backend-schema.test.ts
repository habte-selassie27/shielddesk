import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";

function canonicalSql(): string {
  const dir = resolve(process.cwd(), "sql");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(join(dir, f), "utf8"))
    .join("\n");
}

describe("backend metadata boundary (INV-04)", () => {
  const schema = canonicalSql();

  it("has no raw-text body/title/placeholder-map columns in canonical sql", () => {
    // Scan column definitions, not comments.
    const noComments = schema.split("\n").filter((l) => !l.trimStart().startsWith("--")).join("\n").toLowerCase();
    expect(noComments).not.toMatch(/\braw_text\b|\bextracted_text\b|\bdocument_text\b|\braw_prompt\b/);
    expect(noComments).not.toMatch(/\btitle\s+text\b/); // title_hash is allowed
    expect(noComments).toContain("title_hash");
    expect(noComments).toContain("chars_original");
    expect(noComments).not.toMatch(/create table[^\n]*placeholder/i);
  });
});
