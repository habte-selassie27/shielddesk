import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const SQL_005 = readFileSync(resolve(process.cwd(), "sql/005_persistence.sql"), "utf8");

/** Strip SQL `--` comments and TS `//`/`/* *\/` comments before scanning. */
function stripSqlComments(s: string): string {
  return s.split("\n").filter((l) => !l.trimStart().startsWith("--")).join("\n");
}
function stripTsComments(s: string): string {
  return s
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n").filter((l) => !l.trimStart().startsWith("//")).join("\n");
}

// Column names that would indicate raw/sensitive content. Schema must never contain them.
const FORBIDDEN = [
  "content", "extracted_text", "raw_text", "raw_prompt", "prompt", "response",
  "nonce", "payload_hash", "placeholder", "original", "password", "token",
  "api_key", "secret", "email", "filename", "title", "document_text", "mapping",
];

describe("Slice 2 additive schema (no-raw + ownership)", () => {
  it("sql/005 has no raw/sensitive column names", () => {
    const lower = stripSqlComments(SQL_005).toLowerCase();
    for (const bad of FORBIDDEN) {
      // allow 'title_hash'; disallow bare 'title'
      const re = new RegExp(`\\b${bad}\\b`, "i");
      if (bad === "title") {
        expect(lower).not.toMatch(/\btitle\b(?!_hash)/);
        continue;
      }
      expect(lower, `forbidden token: ${bad}`).not.toMatch(re);
    }
    expect(lower).not.toMatch(/create table[^\n]*placeholder/i);
  });

  it("new tables are user-scoped with cascade delete", () => {
    for (const t of ["privacy_policies", "redaction_sessions", "benchmark_runs", "storage_backups", "sync_events", "user_preferences"]) {
      expect(SQL_005).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS ${t}`, "i"));
    }
    // each new table references users(id) ON DELETE CASCADE
    const cascadeCount = (SQL_005.match(/REFERENCES users\(id\) ON DELETE CASCADE/gi) ?? []).length;
    expect(cascadeCount).toBeGreaterThanOrEqual(6);
  });

  it("sync_events has idempotency + status checks; no duplicate inference table", () => {
    expect(SQL_005).toMatch(/sync_events_idempotency UNIQUE \(user_id, idempotency_key\)/i);
    expect(SQL_005).toMatch(/sync_status.*CHECK/is);
    expect(SQL_005.toLowerCase()).not.toMatch(/create table if not exists inference_runs/); // reconcile to existing `runs`
  });

  it("Drizzle schema contains no raw-text column names", () => {
    const schema = stripTsComments(readFileSync(resolve(process.cwd(), "backend/src/db/schema.ts"), "utf8")).toLowerCase();
    for (const bad of ["extracted_text", "raw_text", "raw_prompt", "nonce", "payload_hash", "placeholder", "api_key", "password", "original_text"]) {
      expect(schema, `forbidden: ${bad}`).not.toContain(bad);
    }
  });

  it("applies cleanly on in-memory Postgres (pg-mem)", async () => {
    const { newDb } = await import("pg-mem");
    const db = newDb();
    db.public.registerFunction({ name: "gen_random_uuid", returns: "uuid", implementation: () => crypto.randomUUID(), impure: true });
    db.public.none(`
      CREATE TABLE users (id TEXT PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
      CREATE TABLE documents_meta (id TEXT PRIMARY KEY, user_id TEXT, title_hash TEXT NOT NULL, revision INT NOT NULL,
        chars_original INT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
    `);
    db.public.none(SQL_005);
    // smoke insert + user-scoped query on a new table
    db.public.none(`INSERT INTO users (id) VALUES ('u1')`);
    db.public.none(`INSERT INTO sync_events (id, user_id, entity_type, entity_id, destination, event_type, idempotency_key)
                    VALUES ('sync_1','u1','audit_event','a1','firestore','x','k1')`);
    const res = db.public.query(`SELECT count(*)::int AS n FROM sync_events WHERE user_id='u1'`);
    expect(res.rows[0].n).toBe(1);
    // duplicate idempotency rejected
    expect(() => db.public.none(`INSERT INTO sync_events (user_id, entity_type, entity_id, destination, event_type, idempotency_key)
                    VALUES ('u1','audit_event','a1','firestore','x','k1')`)).toThrow();
  });
});
