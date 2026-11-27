// backend/src/index.ts
import app from "./app";
import { query } from "./db";
import { config } from "./config";
import { assertAuthConfigured } from "./middleware/auth";

const port = config.port;

const start = async () => {
  // Security posture failures are fatal: never start a server that cannot
  // verify the tokens it is configured to require.
  try {
    assertAuthConfigured();
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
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
