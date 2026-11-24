// backend/src/db.ts
// PostgreSQL pool. This module contains no document text fields.

import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export function query(sql: string, params: readonly unknown[] = []) {
  return pool.query(sql, params as unknown[]);
}

export default pool;
