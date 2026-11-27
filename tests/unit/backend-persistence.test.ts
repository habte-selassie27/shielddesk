import { describe, it, expect, vi, beforeAll } from "vitest";
import request from "supertest";

vi.mock("../../backend/src/db", async () => {
  const { newDb } = await import("pg-mem");
  const db = newDb();
  db.public.registerFunction({ name: "gen_random_uuid", returns: "uuid", implementation: () => crypto.randomUUID(), impure: true });
  db.public.none(`
    CREATE TABLE users (id text PRIMARY KEY, created_at timestamptz);
    CREATE TABLE privacy_policies (
      id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      policy_name text NOT NULL, policy_configuration jsonb NOT NULL DEFAULT '{}'::jsonb,
      policy_version int NOT NULL DEFAULT 1, enabled boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT privacy_policies_user_name_version UNIQUE (user_id, policy_name, policy_version)
    );
    CREATE TABLE redaction_sessions (
      id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      document_id text, entity_count int NOT NULL DEFAULT 0, redaction_count int NOT NULL DEFAULT 0,
      redaction_policy_version int NOT NULL DEFAULT 1, completed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE benchmark_runs (
      id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      benchmark_type text NOT NULL, inference_mode text NOT NULL, model_name text NOT NULL,
      duration_ms int, measured_accuracy int, dataset_identifier text, is_synthetic boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE storage_backups (
      id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      backup_version int NOT NULL, encryption_algorithm text NOT NULL DEFAULT 'AES-256-GCM',
      backup_size bigint NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE sync_events (
      id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      entity_type text NOT NULL, entity_id text NOT NULL, destination text NOT NULL,
      event_type text NOT NULL, idempotency_key text NOT NULL, sync_status text NOT NULL DEFAULT 'pending',
      retry_count int NOT NULL DEFAULT 0, last_error_code text, created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT sync_events_idempotency UNIQUE (user_id, idempotency_key)
    );
    CREATE TABLE user_preferences (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      preference_key text NOT NULL, preference_value jsonb, updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT user_preferences_user_key UNIQUE (user_id, preference_key)
    );
  `);
  db.public.none(`INSERT INTO users (id) VALUES ('anonymous')`);
  const pg = db.adapters.createPg();
  const pool = new pg.Pool();
  return { query: (sql: string, params: unknown[] = []) => pool.query(sql, params), default: pool };
});

vi.stubEnv("BACKEND_REQUIRE_AUTH", "false");
vi.stubEnv("BACKEND_REQUIRE_APP_CHECK", "false");

let app: Awaited<typeof import("../../backend/src/app")>["default"];
beforeAll(async () => {
  ({ default: app } = await import("../../backend/src/app"));
});

describe("backend persistence metadata boundary", () => {
  it("creates and lists privacy policies", async () => {
    const created = await request(app).post("/api/v1/privacy-policies").send({
      id: "policy_12345678", policyName: "default", policyConfiguration: { blockSecrets: true }, policyVersion: 1, enabled: true,
    });
    expect(created.status).toBe(201);
    const listed = await request(app).get("/api/v1/privacy-policies");
    expect(listed.status).toBe(200);
    expect(listed.body.data[0].policyName).toBe("default");
  });

  it("creates redaction sessions and benchmark runs", async () => {
    const session = await request(app).post("/api/v1/redaction-sessions").send({
      id: "session_12345678", documentId: "doc_12345678", entityCount: 3, redactionCount: 2, redactionPolicyVersion: 1,
    });
    expect(session.status).toBe(201);
    const benchmark = await request(app).post("/api/v1/benchmark-runs").send({
      id: "bench_12345678", benchmarkType: "detectors", inferenceMode: "only_on_device", modelName: "sdk-default",
      durationMs: 12, measuredAccuracy: 9500, datasetIdentifier: "synthetic-v1", isSynthetic: true,
    });
    expect(benchmark.status).toBe(201);
  });

  it("records storage backups and user preferences", async () => {
    const backup = await request(app).post("/api/v1/storage-backups").send({
      id: "backup_12345678", backupVersion: 1, encryptionAlgorithm: "AES-256-GCM", backupSize: 1024,
    });
    expect(backup.status).toBe(201);
    const pref = await request(app).post("/api/v1/user-preferences").send({
      preferenceKey: "theme", preferenceValue: "dark",
    });
    expect(pref.status).toBe(201);
    const got = await request(app).get("/api/v1/user-preferences/theme");
    expect(got.status).toBe(200);
    expect(got.body.data.preferenceValue).toBe("dark");
  });

  it("enforces sync-event idempotency and patching", async () => {
    const event = {
      entityType: "audit_event", entityId: "audit_12345678", destination: "firestore",
      eventType: "audit_recorded", idempotencyKey: "audit:audit_12345678", syncStatus: "pending", retryCount: 0,
    };
    const first = await request(app).post("/api/v1/sync-events").send(event);
    expect(first.status).toBe(201);
    const duplicate = await request(app).post("/api/v1/sync-events").send(event);
    expect(duplicate.status).toBe(409);
    const id = first.body.data.id;
    const patched = await request(app).patch(`/api/v1/sync-events/${id}`).send({ syncStatus: "synced", retryCount: 1 });
    expect(patched.status).toBe(200);
    const listed = await request(app).get("/api/v1/sync-events").query({ status: "synced" });
    expect(listed.status).toBe(200);
    expect(listed.body.data.length).toBe(1);
  });

  it("rejects raw-text or oversized fields", async () => {
    const leaked = await request(app).post("/api/v1/privacy-policies").send({
      id: "policy_99999999", policyName: "x", text: "RAW_SENTINEL", policyVersion: 1, enabled: true,
    });
    expect(leaked.status).toBe(400);
    expect(JSON.stringify(leaked.body)).not.toContain("RAW_SENTINEL");
  });
});
