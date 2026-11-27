# Privacy model

## What stays local

- Raw document text (IndexedDB `documents` store and memory only).
- The placeholder → original mapping (memory by default; opt-in IndexedDB). It is never sent to Firebase AI Logic or the backend.
- Deterministic findings, including their matched values.
- Approvals, including single-use nonces.

## What may leave the device

Only the exact sanitized payload the user reviewed and approved, for `ONLY_IN_CLOUD` runs. For user-declared non-sensitive Playground/Lab text, that declaration is the authorization and the text is still scanned first. `PREFER_*` modes are blocked for raw confidential content.

## Detection engine

- Built-in deterministic recognizers: email, phone, IBAN (mod-97), payment card (Luhn), SSN/labelled identifiers, credentials/API keys, IPv4, currency amounts and bounded name heuristics.
- Modular recognizers (`privacy/detectors/`): IPv6 (validated), PEM private-key blocks, bearer/labelled access tokens, and user-defined bounded regex rules.
- Manual spans: the user can create a finding for any selected text range; it enters the same redaction pipeline as a rule finding.
- Every finding carries type, exact UTF-16 offsets into the **original** text, confidence, severity, a versioned `detectorId`, a `validation` result (`validated` / `pattern-only` / `heuristic`), a local `detectedAt` timestamp, and a local-only value.
- Text is NFC-normalized for detection and each span is mapped back through an offset map, so composed characters never shift redactions.
- Overlaps are resolved deterministically by priority, then longer span, then earlier position.

## Anonymization strategies

- Placeholder substitution `[TYPE_N]`, stable within one payload and never encoding the original.
- User-defined replacement labels.
- Full removal (empty replacement).
- Locked categories (`secret`, `iban`, `card`, `identifier`) cannot be un-redacted without a typed `UNLOCK` confirmation that writes an audit event.

## Policy gates

- Request policies map to four literal codes: **A** Strict Local (`strict_local`), **B** Sanitize Before Cloud (`sanitized_hybrid`), **C** No Sensitive Cloud Data (`no_sensitive_cloud`), **D** User-Controlled (`manual_approval`). POLICY C blocks cloud while any sensitive finding is unresolved and disallows cloud-capable `prefer_*` modes.
- Detection presets: `balanced`, `banking`, `healthcare` (no cloud), `legal`, `software`, `custom`, with mandatory categories and custom terms. `evaluateCloudGate()` blocks cloud transmission when a mandatory category was rejected or survives in sanitized text.

## Audit

Metadata only: event id, request id, timestamp, event type, policy outcome, observed source, redaction count, transmission decision and error category. No original values, no mapping table, no credentials. JSON and CSV exports are local downloads.

## Re-identification

Placeholder tokens in the AI response are mapped back to originals **in the browser only**. Unknown placeholder-like tokens are left unchanged and flagged. This is an explicit user toggle, never automatic.
