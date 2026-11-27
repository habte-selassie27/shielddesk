# ShieldDesk architecture

> Privacy-first hybrid AI document workspace. Raw text stays on the device; the cloud only sees a payload the user reviewed and approved.

## Trust boundaries

| Boundary | May contain | May not contain |
|---|---|---|
| Device (browser) | Raw document text, placeholder→original map, local findings, approval secrets | — |
| Firebase AI Logic (cloud) | Approved sanitized payload, fixed task instructions | Raw document text, placeholder map |
| Backend / audit metadata | Hashes, counts, modes, observed source, timestamps, request IDs | Raw text, matched values, tokens |

The gateway persists each stage of a request (`request-created`, `scan-completed`, `sanitized`, `policy-decision`, `approval-recorded`, `inference-started`, `source-observed`, `cloud-fallback`, `result-delivered`) as a discrete metadata-only audit event carrying the same `requestId`. The Inspector reconstructs these into its lifecycle timeline; the Audit page supports date ranges and request-level grouping.

## Request lifecycle (the single path)

```
Page (Workspace / Firewall / Playground / Inspector Lab)
  → createRequestId()
  → runInferenceRequest()            [inference/gateway.ts — THE ONLY DOOR]
      1. structural validation (empty input blocked)
      2. privacy policy (decidePolicy, allowedModes, evaluateCloudGate)
      3. SDK routing policy (router.decide: capability, kill switch, App Check, approval)
      4. executeInference()          [adapter.ts → Firebase AI Logic]
      5. readObservedSource()        [SDK result.response.inferenceSource]
      6. fallback detection + trust check (UNKNOWN → untrusted, output discarded)
      7. Run + AuditEvent with shared requestId
  → UI shows requested mode AND observed source
```

`runCloudAnalysis()` is the approval-specific specialization of the same door: it additionally verifies the single-use approval, recomputes the payload hash at send time, and may require an independent backend consume before dispatch. No page imports inference internals to execute a model directly.

## Layers

- `domain/` — types, clock, result, ids, payload/approval, policy decisions. No imports from other app layers.
- `privacy/` — deterministic detectors, modular recognizers (`detectors/`), anonymization strategies, manual spans, policy presets, re-identification. Pure; no network.
- `inference/` — the **only** Firebase AI Logic surface: capability, modes, adapter, router, gateway, observed source, config, errors.
- `storage/` — IndexedDB repositories. Raw text only in `documents`/`findings`/`payloads` stores.
- `features/` — orchestration shared by pages (`requestPipeline`, `inferenceOrchestrator`, audit facade, metrics, benchmark).
- `pages/`, `components/`, `layouts/` — React UI.

Enforced by `eslint.config.mjs` (`no-restricted-imports`, no `any` in protected layers, no hard-coded model ids).

## Observed source is authoritative

`readObservedSource()` reads `result.response.inferenceSource` (SDK returns lowercase `on_device`/`in_cloud`; both cases are normalized) and maps anything else to `UNKNOWN`. `UNKNOWN` never becomes a successful run. Capability or model readiness is **never** used as evidence of execution location. A `PREFER_*` run that executes on the other source sets `Run.fallback = true` and emits a visible fallback event.

The adapter passes an `AbortSignal` into `generateContent()`, re-checks App Check with a fresh token at each cloud-capable dispatch, requires user activation before on-device initialization (deduplicated, with retry after failure), and rejects on-device prompts above 9,216 estimated tokens or shaped like a multi-turn transcript. This evidence is application-level SDK metadata — not cryptographic attestation.

## Approval binding

`createApproval()` binds SHA-256(payload) + document revision + expiry (10 min, configurable) + single-use nonce. `verifyApproval()` rechecks all of it; `runCloudAnalysis()` claims the nonce synchronously before dispatch and recomputes the hash at send time. An optional backend boundary consumes the approval atomically when `VITE_ENABLE_BACKEND=true`.
