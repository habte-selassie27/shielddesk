// drizzle.config.ts — Drizzle Kit. No secrets here; DATABASE_URL read at runtime.
// Canonical schema lives in backend/src/db/schema.ts; SQL migrations in sql/*.sql
// remain applied by `npm run migrate`. `npm run db:generate` emits SQL to review.
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./backend/src/db/schema.ts",
  out: "./sql/drizzle",
  dialect: "postgresql",
  strict: true,
  verbose: true,
});
