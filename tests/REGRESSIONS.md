# Regressions

Each rehearsal/review bug gets a test before the fix merges (INV-43).

| Symptom | Test | Commit |
|---|---|---|
| Result tab displayed the requested mode as if it were the observed source when no run existed | `tests/e2e/smoke.spec.ts` → "Demo Mode labels scripted output..." (asserts no observed badge when simulated) | current |
| Demo Mode showed scripted output without the required `SIMULATED` label | `tests/e2e/smoke.spec.ts` → "Demo Mode labels scripted output..." | current |
| Backend schema stored raw document text and titles | `tests/unit/backend-schema.test.ts` | current |
| Sample document credential used a prefix the detector did not match (`sk-live-…`) | `tests/unit/gateway.test.ts` + sample scan e2e (secret lock) | current |
| Placeholder assignment was not stable for repeated identical values | `tests/unit/privacy-invariants.test.ts` → "placeholder assignment is stable..." | current |
| `toErrorCode` ignored error messages and misclassified quota errors as unknown | `tests/unit/gateway.test.ts` → "maps SDK failures to taxonomy..." | current |
| Locked secrets could be excluded by simply rejecting the finding | `tests/unit/privacy-invariants.test.ts` → "locked secrets stay redacted..." | current |
| Firestore sync sent the full document (including raw text) | code review + `docs/firebase-api-notes.md` note; metadata-only allowlist in `inference/sync.ts` | current |
| Approval hash covered JSON metadata while the gateway dispatched a different prompt string | `tests/unit/gateway.test.ts` → asserts executor receives `composePrompt(payload)`; `tests/unit/approval-v2.test.ts` → hash binds task instructions | current |
