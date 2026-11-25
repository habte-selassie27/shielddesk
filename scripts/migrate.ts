// scripts/migrate.ts — idempotent SQL migrations for the optional backend.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pool from "../backend/src/db";

async function main(): Promise<void> {
  const files = readdirSync("sql").filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    const sql = readFileSync(join("sql", file), "utf8");
    await pool.query(sql);
    console.log(`applied ${file}`);
  }
  await pool.end();
}

void main().catch((error: unknown) => {
  console.error("migration failed:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
