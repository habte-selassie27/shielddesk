# Live contract test log

This log records real `@live` runs of the four hybrid modes. It is intentionally
empty of results until the demo machine has Firebase config, an App Check token
and the on-device model ready. **No result here is simulated.**

## How to run

1. Follow `docs/demo-environment.md` to enable and download the on-device model.
2. Put real values in `.env.local` (never in git or chat).
3. Open `/spike` in the demo Chrome profile and run steps A–E with the fixed,
   non-sensitive prompt `Reply with the word OK. Do not add anything else.`
4. Paste the copied JSON report below and fill the table with the **observed**
   source for each mode and the exact error codes for blocked steps.

| Date | Machine / Chrome | only_in_cloud | only_on_device | prefer_on_device | prefer_in_cloud | Notes |
|---|---|---|---|---|---|---|
| 2026-11-25 | Linux, Playwright Chromium (Chrome for Testing 159.0.8154.6, headless) | **blocked** `app_check_failed` | **ON_DEVICE** (1003 ms) | **ON_DEVICE** (1003 ms) | **ON_DEVICE** (1558 ms) | Real SDK calls. App Check debug token generated locally but not yet registered in the Firebase console, so cloud was correctly blocked. `LanguageModel.availability()` reported `downloadable`, yet on-device calls succeeded — see notes. |

### Run detail (2026-11-25)

Environment: config present; SDK `firebase@^13.4.0`; App Check `token_failed` (debug token unregistered); online; cloud model from config = SDK default; raw availability = `downloadable`; local capability = `downloadable`.

Fixed prompt for every step: `Reply with the word OK. Do not add anything else.` No document text was used.

- B `only_in_cloud`: blocked before dispatch with `app_check_failed`. No fallback attempted.
- C `only_on_device`: SDK reported `ON_DEVICE`; prompt stayed on this device.
- D `prefer_on_device`: SDK reported `ON_DEVICE`; no cloud fallback needed.
- E `prefer_in_cloud`: SDK reported `ON_DEVICE` — a real on-device outcome for a prefer-cloud request, shown as observed source in the Inspector.

Important nuance: `LanguageModel.availability()` said `downloadable`, but `initializeDeviceModel()` prepared the model and all three on-device runs succeeded. ShieldDesk still reports the raw capability value (`downloadable`) and keeps `only_on_device` blocked in the product until the state is `available` or the user runs **Prepare local model**. This is deliberately conservative (INV-20/21); the spike proves the SDK can succeed earlier.

### Re-check (2026-11-25, later run)

Steps C/D/E again observed `ON_DEVICE` (1011/1002/2131 ms). Step B was still blocked with `app_check_failed` in the headless Playwright browser: each fresh browser context generates its **own** App Check debug token, so a token registered from the demo Chrome profile does not authorise this separate context. This is an environment limitation, not an app fallback — the gateway blocks and does not retry. The developer reports registration is complete in the demo Chrome profile; that profile's `IN_CLOUD` observation has not been captured in this repository, so no `IN_CLOUD` row is claimed here.

## Why this file exists

`AGENTS.md` §10.2 requires an API spike with observed sources before feature
code ships, and `Infra.md` §5.5 requires a Day-0 acceptance check. Until the
rows above are filled with real observations, the SDK symbol names in
`docs/firebase-api-notes.md` are documentation-verified but not runtime-proven
on the demo machine. The app itself never claims otherwise: the Inspector shows
only what the SDK reported for each real run.

### @live run — 2026-11-26T09:09:19.836Z

Base URL: `http://localhost:3000` (fixed non-sensitive prompt only; no document text used).

```text
A · Environment
Check environment
Firebase config present
yes
Firebase SDK (package.json)
^13.4.0
App Check token
token_failed
Online
yes
Cloud model from config
SDK default
F · LanguageModel.availability()
downloadable
Local capability state
downloadable

On-device model can be downloaded, but is not ready yet. Local-only runs are blocked.
```

Results table:

```text
Step	Requested mode	Observed source	Latency	Detail
B	only_in_cloud	app_check_failed	— ms	Blocked or failed: app_check_failed. No fallback was attempted.
C	only_on_device	
●
ON_DEVICE	1018 ms	SDK reported ON_DEVICE. Prompt stayed on this device.
D	prefer_on_device	
●
ON_DEVICE	1002 ms	SDK reported ON_DEVICE. Prompt stayed on this device.
E	prefer_in_cloud	
●
ON_DEVICE	1532 ms	SDK reported ON_DEVICE. Prompt stayed on this device.
```

SDK report:

```json
{
  "environment": {
    "configPresent": true,
    "firebaseSdkVersion": "^13.4.0",
    "appCheck": "token_failed",
    "capability": {
      "status": "downloadable",
      "message": "On-device model can be downloaded, but is not ready yet. Local-only runs are blocked."
    },
    "rawAvailability": "downloadable",
    "online": true,
    "cloudModelConfigured": false
  },
  "results": [
    {
      "step": "B",
      "mode": "only_in_cloud",
      "label": "ONLY_IN_CLOUD",
      "ok": false,
      "errorCode": "app_check_failed",
      "detail": "Blocked or failed: app_check_failed. No fallback was attempted."
    },
    {
      "step": "C",
      "mode": "only_on_device",
      "label": "ONLY_ON_DEVICE",
      "ok": true,
      "observed": "ON_DEVICE",
      "latencyMs": 1018,
      "detail": "SDK reported ON_DEVICE. Prompt stayed on this device."
    },
    {
      "step": "D",
      "mode": "prefer_on_device",
      "label": "PREFER_ON_DEVICE",
      "ok": true,
      "observed": "ON_DEVICE",
      "latencyMs": 1002,
      "detail": "SDK reported ON_DEVICE. Prompt stayed on this device."
    },
    {
      "step": "E",
      "mode": "prefer_in_cloud",
      "label": "PREFER_IN_CLOUD",
      "ok": true,
      "observed": "ON_DEVICE",
      "latencyMs": 1532,
      "detail": "SDK reported ON_DEVICE. Prompt stayed on this device."
    }
  ]
}
```
