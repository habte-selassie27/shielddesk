# Firebase

## AI Logic

All inference goes through `frontend/src/inference/adapter.ts` and the gateway in `frontend/src/inference/gateway.ts`. Firebase AI Logic is called with an explicit `InferenceMode` (`ONLY_ON_DEVICE`, `PREFER_ON_DEVICE`, `PREFER_IN_CLOUD`, `ONLY_IN_CLOUD`). The observed source is read from `result.response.inferenceSource` and normalized by `readObservedSource()`.

The adapter passes an `AbortSignal` into `generateContent()`, re-checks App Check with a fresh token before cloud-capable dispatch, deduplicates on-device initialization after a user gesture, and enforces the 9,216-token and single-turn limits before any call.

## App Check

App Check is initialized before any AI call. Cloud-capable runs are blocked unless `probeAppCheckStatus(true)` returns `token_ok`. A pinned debug token is honored only when registered in the Firebase console; auto-generated `"true"` tokens are dev-only.

## Authentication

Anonymous Firebase Authentication is used by default. The backend verifies Firebase ID tokens with `firebase-admin` when `BACKEND_REQUIRE_AUTH=true`.

## Remote Config

Remote Config overrides in-code defaults for model id, kill switch, payload caps, TTLs and feature flags. Missing or unparseable values fall back to safe defaults. `kill_cloud_runs` fails closed.

## Firestore

Firestore is used for optional real-time metadata sync only. It is never authoritative for original documents. Security rules are in `firestore.rules`.
