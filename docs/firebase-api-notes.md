# Firebase AI Logic API notes (verified 2026-11-25)

Source: official Firebase documentation fetched from `firebase.google.com/docs/ai-logic/*`.
These notes replace the `VERIFY:` markers in the implementation. Re-verify before release because the SDK surface evolves.

## Client initialization (Web)

```ts
import { initializeApp } from "firebase/app";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from "firebase/ai";
import { initializeAppCheck, ReCaptchaV3Provider, getToken } from "firebase/app-check";

const app = initializeApp(firebaseConfig);
initializeAppCheck(app, {
  provider: new ReCaptchaV3Provider(siteKey),
  isTokenAutoRefreshEnabled: true,
});
const ai = getAI(app, { backend: new GoogleAIBackend() });
```

- App Check is enforced for AI Logic by the console setup flow. ShieldDesk selects the credential automatically:
  - **Production:** `VITE_APPCHECK_SITE_KEY` (reCAPTCHA v3 site key) → `ReCaptchaV3Provider`.
  - **Local dev:** `VITE_APPCHECK_DEBUG_TOKEN=true` makes the SDK generate a token; set it to a registered token string to pin one. The global `FIREBASE_APPCHECK_DEBUG_TOKEN` is set **before** `initializeAppCheck`. Debug mode is disabled in Vitest (`MODE === "test"`).
  - **Never** allowlist `localhost` for reCAPTCHA.
- `initializeAppCheck` must run before AI Logic calls. Cloud runs require `probeAppCheckStatus() === "token_ok"`; anything else blocks.

## Hybrid mode and model configuration

The mode is a top-level parameter of `getGenerativeModel`:

```ts
const model = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_ON_DEVICE, // or PREFER_ON_DEVICE / PREFER_IN_CLOUD / ONLY_IN_CLOUD
  inCloudParams: { model: cloudModelId, systemInstruction },
});
```

- `HybridParams.mode` defaults to `PREFER_ON_DEVICE`.
- `HybridParams.inCloudParams` is a `ModelParams`, which requires `model` when supplied.
- `onDeviceParams.createOptions.initialPrompts` can carry a system instruction for the on-device model. ShieldDesk puts guidance in the prompt instead, to avoid coupling to that shape.
- Default cloud model (JS SDK v13+): `gemini-3.5-flash-lite`. It can be overridden via `inCloudParams.model`. ShieldDesk reads the id from `VITE_CLOUD_MODEL` / Remote Config and leaves the SDK default when unset. No model id is hard-coded in feature code.
- On-device web inference requires Firebase AI Logic JS SDK >= 12.5.0. The Chrome Prompt API ships on the **web in Chrome 148** (older notes said 139 + flag; that was the pre-ship/experimental path). The app probes `LanguageModel` directly, so an installed API is authoritative even if the user agent reports an older version. Hardware requirements: desktop OS, ~22 GB free disk, >4 GB VRAM or 16 GB RAM/4 cores, unmetered network for the initial download.
- `model.initializeDeviceModel(onProgress?)` must be called after a user gesture and before prompts. It can auto-start a several-minute download. `ONLY_ON_DEVICE` waits for the download; prefer modes fall back immediately.
- On-device limits: single-turn text generation, max 9216 tokens; structured output supported; no chat, tools, multimodal documents, or token counting.

## Observed inference source

`result.response.inferenceSource` is typed as the lowercase strings `on_device` / `in_cloud` (see `@firebase/ai/dist/ai.d.ts`, `InferenceSource`). `readObservedSource()` normalizes both lowercase and uppercase spellings to `ON_DEVICE` / `IN_CLOUD`; any other or missing value becomes `UNKNOWN` and the run is treated as untrusted. No source is inferred from latency, capability or requested mode.

## Capability reporting

Chrome exposes `LanguageModel.availability()` with `available | downloadable | downloading | unavailable`, and `LanguageModel.create({ monitor })` for download progress (`downloadprogress` with `loaded` in 0..1). ShieldDesk maps these to `supported | downloadable | downloading | unavailable` and blocks `only_on_device` unless the state is `supported`.

## App Check

- Initialization with the debug provider on localhost: set `self.FIREBASE_APPCHECK_DEBUG_TOKEN = true` (or a registered token string) **before** `initializeAppCheck`.
- `getToken(appCheck)` yields a token; ShieldDesk records only ok/failed, never the token value.
- Cloud runs are blocked when token state is not `token_ok`.

## Not-yet-supported (relevant to our design)

- Hybrid: Gemini Live API, server prompt templates, token counting.
- On-device: chat, tools/function calling, image generation, audio/video/PDF input.

## Spike harness (run before release)

Open `/spike` in the demo browser. It is explicitly labeled as a verification harness and uses the fixed prompt `Reply with the word OK. Do not add anything else.` — no document text is involved.

| Step | Harness action | What to record |
|---|---|---|
| A | Check environment | Firebase config present, SDK version from `package.json`, App Check token state, `LanguageModel.availability()`, capability state |
| B | `only_in_cloud` | Observed source (must be `IN_CLOUD`), latency, exact error code if blocked |
| C | `only_on_device` | Observed source (must be `ON_DEVICE`) or exact error code, latency |
| D | `prefer_on_device` | Which source actually answered |
| E | `prefer_in_cloud` | Which source actually answered |
| F | Capability row | Raw availability value and what each state means on this machine |
| G | Not implemented | Streaming is optional and not needed for the product |
| H | This file | Paste the copied JSON report below and keep the verified symbol names current |

### Recorded results (2026-11-25, real SDK)

Executed in Linux / Playwright Chromium (Chrome for Testing 159.0.8154.6, headless) with the repo-root `.env.local` loaded by Vite (`envDir` fix). Fixed non-sensitive prompt only.

| Step | Mode | Observed source | Latency | Outcome |
|---|---|---|---|---|
| A | environment | — | — | config present, SDK `^13.4.0`, App Check `token_failed`, online, cloud model = SDK default, raw availability `downloadable` |
| B | `only_in_cloud` | — | — | blocked with `app_check_failed` (debug token not registered); no fallback |
| C | `only_on_device` | `ON_DEVICE` | 1003 ms | success |
| D | `prefer_on_device` | `ON_DEVICE` | 1003 ms | success |
| E | `prefer_in_cloud` | `ON_DEVICE` | 1558 ms | success — real on-device outcome for a prefer-cloud request |

Verified from real calls: `InferenceMode.ONLY_ON_DEVICE`, `PREFER_ON_DEVICE`, `PREFER_IN_CLOUD`, `ONLY_IN_CLOUD`, `getGenerativeModel`, `initializeDeviceModel`, `generateContent`, and `result.response.inferenceSource` returning `ON_DEVICE`. `IN_CLOUD` is **not yet observed** because App Check enforcement blocked the only cloud step; that row remains open until the debug token is registered in the Firebase console.

Nuance: `LanguageModel.availability()` returned `downloadable`, but on-device calls succeeded after SDK initialization. The app still reports the raw capability and keeps `only_on_device` blocked until `available` (or after **Prepare local model**) — conservative by design.

### Re-check (2026-11-26, regular Chrome profile)

Real SDK runs in desktop Chrome with the model `available` / capability `supported`:

| Step | Mode | Observed source | Latency | Outcome |
|---|---|---|---|---|
| A | environment | — | — | config present, SDK `^13.4.0`, App Check local probe `token_ok`, online, SDK-default cloud model, raw availability `available` |
| B | `only_in_cloud` | — | — | **blocked** `app_check_failed`; HTTP 401 body: `Firebase App Check token is invalid.` (`UNAUTHENTICATED`) |
| C | `only_on_device` | `ON_DEVICE` | 2467 ms | success |
| D | `prefer_on_device` | `ON_DEVICE` | 1688 ms | success |
| E | `prefer_in_cloud` | `ON_DEVICE` | 1983 ms | success |

The `token_ok` probe is **local only**. A 401 from the AI endpoint means the pinned debug token is not registered for project `accessbridge-7645c`; registering it in Firebase console is the remaining step before `IN_CLOUD` can be claimed. No cloud fallback has been observed.

Full dated log: [`contract-test-log.md`](contract-test-log.md).

## Decisions recorded

- All AI requests — Workspace cloud/local runs, Privacy Firewall scan assist, Playground and Inspector Lab — enter `runInferenceRequest()` in `inference/gateway.ts`. Pages no longer call the adapter directly.
- Fallback is detected by comparing the requested mode with the SDK-reported source, and is recorded as `Run.fallback` plus an audit event. It is never assumed from the mode.
- `runCloudAnalysis` uses `ONLY_IN_CLOUD` for deep analysis: no silent fallback.
- `runLocalOnly` uses `ONLY_ON_DEVICE`: no silent cloud fallback.
- Requested mode and observed source are displayed side by side; observed is authoritative.
