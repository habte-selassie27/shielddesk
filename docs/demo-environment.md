# Demo environment

## Automated test environment (observed 2026-11-25)

- Browser: Playwright Chromium / Chrome for Testing 159.0.8154.6 (headless), Linux.
- Local capability probe: `downloadable` (Chrome Prompt API present; raw `LanguageModel.availability()` = `downloadable`).
- **Real SDK spike:** `only_on_device`, `prefer_on_device` and `prefer_in_cloud` all actually observed `ON_DEVICE` (1003/1003/1558 ms). The app's router remains conservative and blocks `only_on_device` until capability is `available`.
- App Check: `token_failed` — the locally generated debug token is **not registered** in the Firebase console, so `only_in_cloud` is correctly blocked with `app_check_failed`. No cloud fallback was attempted.
- Demo Mode: verified to label scripted output `SIMULATED · Scripted demo output` and record no fake run.
- Root `.env.local` is loaded by Vite via `envDir` in `frontend/vite.config.ts`; no values are committed.

## Regular Chrome profile — observed 2026-11-26

In desktop (non-headless) Chrome on this machine the on-device model is genuinely ready: `LanguageModel.availability()` = `available`, capability `supported`, with real `ON_DEVICE` results at 2467 ms (`only_on_device`), 1688 ms (`prefer_on_device`) and 1983 ms (`prefer_in_cloud`). This is the environment to use for the demo video.

App Check's local probe reported `token_ok` with the pinned debug token from `.env.local`, but `only_in_cloud` was still rejected with HTTP 401 from the AI endpoint. The token must be registered in Firebase console → App Check → Apps → Manage debug tokens for project `accessbridge-7645c` before a cloud run will succeed.

## Required for a real hybrid demo

- Use a **regular Chrome 148+** profile (e.g. Chrome 158). Chrome for Testing 139 does **not** expose the web Prompt API (`self.LanguageModel` is undefined), so it correctly shows `unavailable`.
- On-device model downloaded early (can take several minutes). Confirm `await LanguageModel.availability()` returns `available` in DevTools before recording. Hardware: desktop OS, ~22 GB free disk, >4 GB VRAM or 16 GB RAM/4 cores.
- Firebase web config in `.env.local` (done for project `accessbridge-7645c`), AI Logic enabled with App Check enforcement on.
- For localhost: `VITE_APPCHECK_DEBUG_TOKEN=true`; open `/spike`, run **Check environment**, then look in the browser console for `Firebase App Check debug token: …`, register it in Firebase console → App Check → Apps → Manage debug tokens, and re-check. Alternatively paste the registered token string into `.env.local`.
- For the deployed domain: set `VITE_APPCHECK_SITE_KEY` to the reCAPTCHA v3 site key and leave the debug token unset.
- Open `/spike` (link from Settings → SDK verification) and run A–E. Copy the JSON report into `docs/firebase-api-notes.md` and record the observed source for each mode here.
- Verify `result.response.inferenceSource` is reported for all four modes in `Playground` and record the values here.

## Why the capability pills can be red

**Local AI unavailable — no `LanguageModel` API.** The web Prompt API ships in
Chrome **148+** (current Chrome docs). Chrome for Testing 139 (the automated-testing
build) does not expose `self.LanguageModel`, so the app reports `unavailable` rather
than attempting a doomed call. Use your regular Chrome 158 profile; in DevTools,
`await LanguageModel.availability()` should return `available` or `downloadable`.
If it returns `unavailable`, check hardware requirements (~22 GB free disk,
>4 GB VRAM or 16 GB RAM/4 cores, unmetered network) and `chrome://on-device-internals`.
Rules-based scanning in the Workspace keeps working regardless.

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

## Content Security Policy

`firebase.json` ships an **enforcing** `Content-Security-Policy` for Hosting. It
allows self-hosted scripts/styles, reCAPTCHA frames and Firebase/Google API
connect sources; it does not allow inline scripts or external analytics. If a
future SDK change breaks the hosted app, change the header key back to
`Content-Security-Policy-Report-Only`, redeploy, fix the violation from the
browser console, then switch back to enforcing.

## Honest fallback for judges without local AI

1. Load the sample document and scan locally (rules only).
2. Build the payload, approve, and run. If App Check is configured, the cloud path reports `IN_CLOUD`; if not, the app blocks and shows why.
3. Use Demo Mode only to show the labeled scripted output; never present it as a real inference run.

Record the exact browser version, OS, and observed sources here after the first successful live run.
