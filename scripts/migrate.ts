// scripts/migrate.ts — idempotent SQL migrations, applied in filename order in one transaction.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pool from "../backend/src/db";

async function main(): Promise<void> {
  const client = await pool.connect();
  const files = readdirSync("sql").filter((f) => f.endsWith(".sql")).sort();
  try {
    await client.query("BEGIN");
    for (const file of files) {
      const sql = readFileSync(join("sql", file), "utf8");
      await client.query(sql);
      console.log(`applied ${file}`);
    }
    await client.query("COMMIT");
    console.log(`migration complete (${files.length} files)`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  console.error("migration failed:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
