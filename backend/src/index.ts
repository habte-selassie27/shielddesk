// backend/src/index.ts
import app from "./app";
import { query } from "./db";

const port = process.env.PORT ? Number(process.env.PORT) : 4000;

const start = async () => {
  try {
    const res = await query("SELECT 1 as ok");
    console.log("db ok", (res.rows[0] as { ok: number }).ok);
  } catch (e) {
    console.log("db not ready (continuing)", e instanceof Error ? e.message : e);
  }
  app.listen(port, () => {
    console.log(`backend listening on http://localhost:${port}`);
  });
};

void start();
