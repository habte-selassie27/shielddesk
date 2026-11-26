import { describe, it, expect, vi, beforeAll } from "vitest";
import request from "supertest";

// In-memory Postgres for endpoint tests. Tokens are disabled here; real token
// verification is covered by auth/appcheck contract in Backend.md §12.9.
vi.mock("../../backend/src/db", async () => {
  const { newDb } = await import("pg-mem");
  const db = newDb();
  db.public.none(`
    CREATE TABLE users (id text PRIMARY KEY, created_at bigint);
    CREATE TABLE runs (id text PRIMARY KEY, user_id text, document_id text, task text,
      requested_mode text, observed_source text, model text, status text, latency_ms int,
      payload_hash text, input_chars int, output_chars int, error_code text, created_at bigint);
    CREATE UNIQUE INDEX runs_unique ON runs (user_id, id);
    CREATE TABLE approvals (id text PRIMARY KEY, user_id text, document_id text, document_revision int,
      payload_hash text, created_at timestamp, expires_at timestamp, used_at timestamp, revoked_at timestamp);
    CREATE UNIQUE INDEX approvals_unique ON approvals (user_id, id);
    CREATE TABLE audit_events (id text PRIMARY KEY, user_id text, kind text, at bigint,
      document_id text, run_id text, meta text);
    CREATE UNIQUE INDEX audit_unique ON audit_events (user_id, id);
  `);
  const pg = db.adapters.createPg();
  const pool = new pg.Pool();
  return {
    query: (sql: string, params: unknown[] = []) => pool.query(sql, params),
    default: pool,
  };
});

vi.stubEnv("BACKEND_REQUIRE_AUTH", "false");
vi.stubEnv("BACKEND_REQUIRE_APP_CHECK", "false");

const HASH = "a".repeat(64);
const run = {
  id: "run_12345678",
  documentId: "doc_12345678",
  task: "cloud_analysis",
  requestedMode: "only_in_cloud",
  observedSource: "IN_CLOUD",
  model: "sdk-default",
  status: "succeeded",
  inputChars: 120,
  createdAt: 1_700_000_000_000,
};

let app: Awaited<typeof import("../../backend/src/app")>["default"];
beforeAll(async () => {
  ({ default: app } = await import("../../backend/src/app"));
});

describe("Tier B API contract (Backend.md §12.3)", () => {
  it("health reports a version without auth", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.version).toBeTruthy();
  });

  it("creates a run, returns 409 on duplicate and rejects raw text with 400", async () => {
    const created = await request(app).post("/api/v1/runs").send(run);
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ ok: true, data: { id: run.id } });

    const dup = await request(app).post("/api/v1/runs").send(run);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("duplicate");

    const leaked = await request(app).post("/api/v1/runs").send({ ...run, id: "run_99999999", text: "RAW_SENTINEL" });
    expect(leaked.status).toBe(400);
    expect(JSON.stringify(leaked.body)).not.toContain("RAW_SENTINEL");
  });

  it("lists runs with cursor pagination and filters", async () => {
    await request(app).post("/api/v1/runs").send({
      ...run, id: "run_87654321", createdAt: 1_700_000_000_001,
    });
    const res = await request(app).get("/api/v1/runs").query({ limit: 1, status: "succeeded" });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.items)).toBe(true);
    expect(res.body.data.nextCursor).toBeTruthy();
    const next = await request(app).get("/api/v1/runs").query({ cursor: res.body.data.nextCursor });
    expect(next.status).toBe(200);
  });

  it("returns privacy-safe summaries", async () => {
    const res = await request(app).get("/api/v1/runs/summary");
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty("bySource");
    expect(res.body.data).toHaveProperty("byStatus");
    expect(res.body.data).toHaveProperty("medianLatency");
    expect(res.body.data).toHaveProperty("blocked");
  });

  it("accepts audit events and approvals, and patches approvals", async () => {
    const audit = await request(app).post("/api/v1/audit").send({
      id: "audit_12345678", kind: "cloud_run", at: 1_700_000_000_001, meta: { mode: "only_in_cloud" },
    });
    expect(audit.status).toBe(201);

    const appr = await request(app).post("/api/v1/approvals").send({
      id: "appr_12345678", documentId: "doc_12345678", documentRevision: 1,
      payloadHash: HASH, createdAt: 1_700_000_000_000, expiresAt: 1_700_000_000_600,
    });
    expect(appr.status).toBe(201);
    const patched = await request(app).patch("/api/v1/approvals/appr_12345678").send({ usedAt: 1_700_000_000_100 });
    expect(patched.status).toBe(200);
  });

  it("independently verifies and consumes an approval at the backend boundary", async () => {
    await request(app).post("/api/v1/approvals").send({
      id: "appr_87654321", documentId: "doc_12345678", documentRevision: 2,
      payloadHash: HASH, createdAt: 1_700_000_000_000, expiresAt: 1_700_000_000_600,
    });
    const consume = await request(app).post("/api/v1/approvals/appr_87654321/consume").send({
      payloadHash: HASH, documentRevision: 2, at: 1_700_000_000_100,
    });
    expect(consume.status).toBe(200);
    expect(consume.body).toEqual({ ok: true, data: { consumed: true } });

    const replay = await request(app).post("/api/v1/approvals/appr_87654321/consume").send({
      payloadHash: HASH, documentRevision: 2, at: 1_700_000_000_200,
    });
    expect(replay.status).toBe(409);
    expect(replay.body.error.code).toBe("approval_used");

    await request(app).post("/api/v1/approvals").send({
      id: "appr_aaaaaaaa", documentId: "doc_12345678", documentRevision: 1,
      payloadHash: HASH, createdAt: 1_700_000_000_000, expiresAt: 1_700_000_000_600,
    });
    const wrongHash = await request(app).post("/api/v1/approvals/appr_aaaaaaaa/consume").send({
      payloadHash: "b".repeat(64), documentRevision: 1, at: 1_700_000_000_200,
    });
    expect(wrongHash.status).toBe(409);
    expect(wrongHash.body.error.code).toBe("approval_hash_mismatch");
  });

  it("deletes all server data for the uid", async () => {
    const res = await request(app).delete("/api/v1/me");
    expect(res.status).toBe(204);
  });
});
