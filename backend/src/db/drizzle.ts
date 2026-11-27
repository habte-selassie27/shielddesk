// backend/src/db/drizzle.ts
// Additive Drizzle ORM client. Existing hand-written repos use `backend/src/db.ts`
// (pool.query). New metadata-only repos may use Drizzle. No raw-text columns exist
// in the schema; see backend/src/db/schema.ts and sql/*.sql.

import { drizzle } from "drizzle-orm/node-postgres";
import pool from "../db";
import * as schema from "./schema";

export const db = drizzle(pool, { schema });
export type DrizzleDb = typeof db;
