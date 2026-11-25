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

**Still required for the demo machine:** register the local App Check debug token in Firebase console → App Check → Apps → Manage debug tokens, re-check App Check, then re-run B–E to verify `IN_CLOUD`.

## Why this file exists

`AGENTS.md` §10.2 requires an API spike with observed sources before feature
code ships, and `Infra.md` §5.5 requires a Day-0 acceptance check. Until the
rows above are filled with real observations, the SDK symbol names in
`docs/firebase-api-notes.md` are documentation-verified but not runtime-proven
on the demo machine. The app itself never claims otherwise: the Inspector shows
only what the SDK reported for each real run.
