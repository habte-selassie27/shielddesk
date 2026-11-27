# Testing

## Commands

```bash
npm install
npm run typecheck      # frontend + backend strict TS
npm run lint           # layering, no-console, no hard-coded model ids
npm test               # Vitest unit + integration (jsdom + fake-indexeddb)
npm run build          # production bundle
npm run e2e            # Playwright smoke + a11y
npm run corpus         # regenerate deterministic synthetic corpus
npm run bench          # recompute detector metrics
npm run check:secrets  # fail on committed credentials
npm run check:logs     # fail on document-derived console output
npm run test:live      # @live Firebase contract test (manual, real SDK)
```

## What is mocked

Unit tests inject fake executors for the inference gateway and fake run/audit sinks. They prove policy, approval binding, fallback detection and fail-closed behavior **without** contacting Firebase. They are not evidence that a live model call succeeded.

## What is real

- `npm run test:live` and the `/spike` harness call the installed Firebase AI Logic SDK through App Check. Results and exact observed sources are recorded in `docs/contract-test-log.md` and `docs/firebase-api-notes.md`.
- Playwright's `no-network local run` scenario intercepts requests and asserts zero calls to AI endpoints for `only_on_device`.

## Key suites

- `tests/unit/unified-gateway.test.ts` — single-door enforcement, every mode, fallback, fail-closed, request-id propagation.
- `tests/unit/gateway.test.ts` — approved cloud path, replay, expiry, hash mutation, unverified source.
- `tests/unit/router.test.ts`, `tests/unit/approval*.test.ts` — mode policy and approval binding.
- `tests/unit/detectors.test.ts`, `tests/unit/detector-fixtures.test.ts`, `tests/unit/privacy*.test.ts` — recognizers, per-detector ground-truth fixtures (≥10 positives, ≥10 negatives, ~200 KB ReDoS case), NFC offsets, overlaps, redaction strategies.
- `tests/unit/policy-codes.test.ts`, `tests/unit/lifecycle-events.test.ts` — POLICY A–D and persisted lifecycle stages.
- `tests/unit/adapter-hybrid.test.ts`, `tests/unit/device-init.test.ts` — abort signal, fresh App Check token, user-gesture gate, on-device token/turn limits and init dedupe (mocked SDK unit tests, not live Firebase evidence).
- `tests/unit/request-pipeline.test.ts` — policy decisions and lifecycle trace.
- `tests/unit/audit-hygiene.test.ts` — metadata-only guard and observed-source normalization.
- `tests/e2e/` — smoke and accessibility.

## Regression policy

Every bug found in rehearsal gets a failing test before the fix. Log entries live in `tests/REGRESSIONS.md`.
