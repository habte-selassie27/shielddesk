// backend/src/index.ts
import app from "./app";
import { query } from "./db";
import { config } from "./config";
import { assertAuthConfigured } from "./middleware/auth";

const port = config.port;

const start = async () => {
  try {
    assertAuthConfigured();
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
