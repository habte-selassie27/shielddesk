# Security and threat model

## Invariants enforced in code

| ID | Invariant | Where |
|---|---|---|
| INV-01 | Every AI request enters `runInferenceRequest` / `runCloudAnalysis` | `inference/gateway.ts`; pages no longer call the adapter |
| INV-02 | Unique request id per request | `createRequestId()`, propagated to Run + Audit |
| INV-03 | Original document never modified by sanitization | `applyRedactions()` returns a new string |
| INV-04 | Original values never in cloud audit metadata | `assertMetaSafe()`, metadata-only Run/Audit schemas |
| INV-05 | Only approved payloads reach cloud inference | approval verify + hash recompute + single-use claim |
| INV-06 | `ONLY_ON_DEVICE` never silently executes in cloud | adapter source check + gateway trust check |
| INV-07 | `PREFER_ON_DEVICE` source verified after every run | `readObservedSource()` + `Run.fallback` |
| INV-08 | Missing source metadata becomes `UNKNOWN` | `observed.ts` |
| INV-09 | Local availability is not evidence of local execution | source read only from SDK response |
| INV-10 | Scan/policy failures fail closed | gateway `block()` records a blocked run and returns error |
| INV-11/12/13 | Approval bound to payload/revision/expiry; single use | `domain/approval.ts`, `gateway.ts` |
| INV-14 | Inspector reflects actual lifecycle events | request-id correlated audit events |
| INV-15 | Blocked transmissions counted and visible | blocked Run + `blocked-transmission` audit |
| INV-16 | No fabricated metrics or sources | no simulated source in real runs; Demo Mode is labeled |
| INV-17 | No direct Gemini REST bypass | only `firebase/ai` in `inference/`; no AI REST calls |
| INV-18 | Cloud fallback respects policy | `allowedModes`, `decidePolicy`, `evaluateCloudGate` before execution |
| INV-19 | Placeholder mappings remain local | map lives in memory / opt-in IndexedDB only |
| INV-20 | Local-only requests cannot be sent via secondary entry points | Playground/Lab/local assist all use the gateway |

## Threats and mitigations

- **Accidental leak:** locked secrets, masked previews, mandatory-category policy gate, typed `UNLOCK` confirmation (audited).
- **Approval replay / TOCTOU:** hash recompute at send time, synchronous single-use claim, optional atomic backend consume.
- **Prompt injection in the document:** fixed system instruction says to treat document text as data and ignore embedded instructions; sanitized payload uses placeholders only; output is rendered through a sanitized markdown component.
- **Fake local run:** SDK-reported source is authoritative; Playwright no-network scenario asserts zero AI requests during local-only runs.
- **Telemetry / log leak:** no `console.log` of document-derived values; audit meta capped at 64 chars per string; `check:logs` and `check:secrets` scripts.
- **App Check bypass:** App Check initialized before AI calls; cloud runs blocked unless `token_ok`. A pinned debug token is honored only when registered in the Firebase console; `"true"` (auto-generated) is dev-only.
- **ReDoS from custom rules:** patterns capped at 200 chars; lookarounds, backreferences and nested quantifiers rejected.

## Honest limitations

Detection is defense in depth, not perfect anonymization. On-device availability depends on browser, OS, hardware and download state. This product makes no compliance certification claim and does not guarantee that every sensitive value is found.
