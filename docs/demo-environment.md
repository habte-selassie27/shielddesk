# Demo environment

## Automated test environment (observed 2026-11-25)

- Browser: Playwright Chromium / Chrome for Testing 159.0.8154.6 (headless), Linux.
- Local capability probe: `downloadable` (Chrome Prompt API present; raw `LanguageModel.availability()` = `downloadable`).
- **Real SDK spike:** `only_on_device`, `prefer_on_device` and `prefer_in_cloud` all actually observed `ON_DEVICE` (1003/1003/1558 ms). The app's router remains conservative and blocks `only_on_device` until capability is `available`.
- App Check: `token_failed` — the locally generated debug token is **not registered** in the Firebase console, so `only_in_cloud` is correctly blocked with `app_check_failed`. No cloud fallback was attempted.
- Demo Mode: verified to label scripted output `SIMULATED · Scripted demo output` and record no fake run.
- Root `.env.local` is loaded by Vite via `envDir` in `frontend/vite.config.ts`; no values are committed.

## Required for a real hybrid demo

- Chrome desktop **139+** with `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` set to Enabled.
- On-device model downloaded early (can take several minutes). Confirm `LanguageModel.availability()` returns `available` before recording.
- Firebase web config in `.env.local` (done for project `accessbridge-7645c`), AI Logic enabled with App Check enforcement on.
- For localhost: `VITE_APPCHECK_DEBUG_TOKEN=true`; open `/spike`, run **Check environment**, then look in the browser console for `Firebase App Check debug token: …`, register it in Firebase console → App Check → Apps → Manage debug tokens, and re-check. Alternatively paste the registered token string into `.env.local`.
- For the deployed domain: set `VITE_APPCHECK_SITE_KEY` to the reCAPTCHA v3 site key and leave the debug token unset.
- Open `/spike` (link from Settings → SDK verification) and run A–E. Copy the JSON report into `docs/firebase-api-notes.md` and record the observed source for each mode here.
- Verify `result.response.inferenceSource` is reported for all four modes in `Playground` and record the values here.

## Why the capability pills can be red

**Local AI unavailable — Chrome 138.** On-device inference via Firebase AI Logic
requires desktop Chrome **139+** with the Prompt API flag. The app reads
`navigator.userAgent`, sees 138, and reports `unavailable` rather than attempting
a doomed call. Update Chrome (or use the demo machine's 139+ profile) and enable
`chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`. Rules-based scanning
in the Workspace keeps working regardless.

**App Check token_failed — repeated 403s in the console.** With
`VITE_APPCHECK_DEBUG_TOKEN=true`, the SDK generates a **new** debug token for each
browser profile/session and logs it to the console. That exact token must be
registered in Firebase console → App Check → Apps → Manage debug tokens. A token
registered from an earlier session will not authorise a different profile. To make
it stable, set `.env.local` to a **registered token string** instead of `true`:

```
VITE_APPCHECK_DEBUG_TOKEN=<the token you registered>
```

Then press **Re-check** in the top bar or Settings (this clears the 30-second
probe cache). Never paste the token into chat, source files or git.

Note: `only_on_device` inference does **not** require App Check; the adapter was
fixed so local-only runs no longer fail with 403 when the token is missing. Cloud
runs still fail closed until a token is registered.

## Honest fallback for judges without local AI

1. Load the sample document and scan locally (rules only).
2. Build the payload, approve, and run. If App Check is configured, the cloud path reports `IN_CLOUD`; if not, the app blocks and shows why.
3. Use Demo Mode only to show the labeled scripted output; never present it as a real inference run.

Record the exact browser version, OS, and observed sources here after the first successful live run.
