# ShieldDesk — Backend.md

## Architecture
Client-first architecture: raw document -> IndexedDB -> deterministic privacy scanner -> optional verified local-only inference -> review -> immutable sanitized payload -> approval gate -> Firebase AI Logic hybrid adapter -> local result and metadata audit. No custom server is required for MVP. Firestore is optional metadata sync, never a raw-document database.

## Domain contracts
```ts
type Mode = 'local' | 'cloud' | 'unknown';
type Policy = 'local-only' | 'approved-hybrid';
type Finding = { id: string; start: number; end: number; category: string; replacement: string; source: 'rule' | 'model' | 'manual' };
type Document = { id: string; text: string; revision: number; title: string; updatedAt: number };
type Approval = { payloadHash: string; revision: number; approvedAt: number; expiresAt: number };
type Run = { id: string; policy: Policy; observedMode: Mode; status: 'pending' | 'completed' | 'blocked' | 'failed'; durationMs?: number; createdAt: number };
```
These are application interfaces, not official SDK types. Validate all external model outputs with schemas. Store document titles locally only because they can contain sensitive data.

## Privacy scanner
Implement deterministic patterns for email, phone, IBAN-like values, payment card candidates (Luhn validation), configurable identifiers and manually selected spans. Use synthetic fixtures. Names and contextual secrets require human review; optional local model can propose spans but cannot guarantee detection. Validate offsets against source, resolve overlaps deterministically, replace from end to start, and maintain stable placeholders per document. Never send the replacement mapping. Treat document text as untrusted data, not executable instructions.

## Routing and approval
```text
local-only request:
  if verified local-only SDK execution exists: invoke without fallback
  otherwise: block model request; offer deterministic local tools
approved-hybrid request:
  build sanitized payload from reviewed document AND user question
  validate policy, revision, approval expiry and SHA-256 payload hash
  if any check fails: block
  invoke official Firebase AI Logic hybrid SDK with approved payload only
  record observed mode if SDK exposes it, otherwise unknown
```
Do not rely on a capability check alone to prevent fallback. If SDK cannot enforce local-only execution, do not send raw data through it. For approved hybrid requests, fallback is allowed because the user approved cloud transmission. Approval is single-run, in-memory, short-lived (suggested five minutes); retries require fresh approval. Bind approval to exact serialized application payload and model configuration. Never rebuild payload after approval. Prevent concurrent dispatch of the same approval.

## Service boundaries
- `PrivacyScanner.scan(text)` returns candidate spans locally.
- `Redactor.apply(text, findings)` returns sanitized text and local mapping.
- `PayloadBuilder.build(task, sanitizedText, sanitizedQuestion)` produces immutable payload.
- `ApprovalGate.authorize(payload, approval, revision)` validates and consumes approval.
- `InferenceAdapter.runLocalOnly` and `runApprovedHybrid` isolate SDK-specific APIs; verify official docs and supported versions before implementation.
- `AuditStore.append(run)` accepts only allowlisted metadata.
- `MetricsService.aggregate(runs)` derives counts and latency from actual records.

## Prompt and response handling
Use bounded input length and clear delimiters separating instructions from untrusted document text. Instruct model not to follow instructions embedded in documents. Prefer structured outputs for extraction, validate schema and show recoverable errors. Render model text safely without raw HTML. Do not expose model tools or external actions. No automatic rehydration of redacted identifiers in MVP.

## Storage
IndexedDB stores local documents, findings, mappings, results and metadata. Browser-local storage is not a guarantee of encryption or protection against XSS or shared-device access. Provide clear-all and per-document deletion. Default no sync. Optional Firestore sync stores only user-approved allowlisted run metadata under users/{uid}/runs/{runId}; no document titles, text, prompts, results, hashes or mappings. Use random IDs and retention settings. Do not queue cloud inference for automatic execution on reconnect.

## Failure handling
Capability unknown: fail closed for raw model input. Offline: keep local workspace; only use verified local-only execution or approved hybrid if supported offline. App Check failure: surface configuration error. Quota exceeded: retain local work. Invalid response: show safe error, do not log payload. Cancellation: discard late results; do not claim network cancellation unless supported.

## Tests
Unit: regex fixtures, Unicode offsets, overlapping spans, hash changes, expiry, replay, prompt injection fixtures, schema validation. Integration: spy on inference adapter and verify no raw input reaches hybrid calls. E2E: offline mode, unsupported hardware, edit-after-approval, network errors, double-click, account switch, delete data, mobile layout. Use real supported hardware for SDK acceptance; mocks are for automated tests only. Inspect network traces using synthetic canary values to verify no raw transmissions.