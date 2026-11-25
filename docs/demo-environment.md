# Demo environment

## Automated test environment (observed 2026-11-25)

- Browser: Playwright Chromium / Chrome for Testing 159.0.8154.6 (headless).
- Local model capability: `downloadable` (Chrome Prompt API present, model not downloaded, required flag not enabled).
- Result: `only_on_device` runs are **blocked**; the e2e test asserts **zero** AI network requests for that path. Rule-based scanning still works.
- App Check: `unknown` (no site key configured in this environment), so cloud runs are blocked. The e2e flow asserts the fail-closed banner and Inspector entry.
- Demo Mode: verified to label scripted output `SIMULATED · Scripted demo output` and record no fake run.

## Required for a real hybrid demo

- Chrome desktop **139+** with `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` set to Enabled.
- On-device model downloaded early (can take several minutes). Confirm `LanguageModel.availability()` returns `available` before recording.
- Firebase web config in `.env.local`, an App Check site key (production provider or registered debug token), and AI Logic enabled with enforcement on.
- Open `/spike` (link from Settings → SDK verification) and run A–E. Copy the JSON report into `docs/firebase-api-notes.md` and record the observed source for each mode here.
- Verify `result.response.inferenceSource` is reported for all four modes in `Playground` and record the values here.

## Honest fallback for judges without local AI

1. Load the sample document and scan locally (rules only).
2. Build the payload, approve, and run. If App Check is configured, the cloud path reports `IN_CLOUD`; if not, the app blocks and shows why.
3. Use Demo Mode only to show the labeled scripted output; never present it as a real inference run.

Record the exact browser version, OS, and observed sources here after the first successful live run.
