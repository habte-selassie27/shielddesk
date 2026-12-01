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
const ai = getAI(app, {
  backend: new GoogleAIBackend(),
  useLimitedUseAppCheckTokens: true,
});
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
- `getToken(appCheck)` yields a session token; ShieldDesk records only ok/failed, never the token value.
- Cloud runs are blocked when token state is not `token_ok`.

### Replay protection: session tokens are rejected (2026-12-01)

Symptom: the debug token exchange succeeds (`HTTP 200`, valid JWT whose `aud` is
`projects/<number>` + `projects/<id>`), the local probe reports `token_ok`, and
every cloud run still fails:

```
POST https://firebasevertexai.googleapis.com/v1beta/projects/<id>/models/gemini-3.5-flash-lite:generateContent
401 { "message": "Firebase App Check token is invalid.", "status": "UNAUTHENTICATED" }
```

Cause: this project has **App Check replay protection** enabled for Firebase AI
Logic. With replay protection, the proxy accepts only a **freshly minted,
single-use (limited-use) token** per request and rejects cached session tokens.
The generic 401 does not say so; the published docs describe this case as a 403.

Verified with the same request body and headers:

| Credential | Result |
|---|---|
| Session token (`exchangeDebugToken`, ttl `3600s`) | `401 Firebase App Check token is invalid.` |
| Limited-use token (`exchangeDebugToken` + `"limitedUse": true`, ttl `300s`) | `200` + a real completion |

Fix: create the AI instance with limited-use tokens enabled.

```ts
const ai = getAI(app, {
  backend: new GoogleAIBackend(),
  useLimitedUseAppCheckTokens: true, // required when replay protection is enforced
});
```

The flag must be identical on every `getAI()` call for the same app + backend;
changing it after initialization throws `ALREADY_INITIALIZED`. The AI SDK then
calls `AppCheck.getLimitedUseToken()` for each request instead of `getToken()`.
The capability probe (`mintProbeToken`) mints a limited-use token too, otherwise
the UI reports `token_ok` while every dispatch is rejected.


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

Verified from real calls: `InferenceMode.ONLY_ON_DEVICE`, `PREFER_ON_DEVICE`, `PREFER_IN_CLOUD`, `ONLY_IN_CLOUD`, `getGenerativeModel`, `initializeDeviceModel`, `generateContent`, and `result.response.inferenceSource` returning `ON_DEVICE`. `IN_CLOUD` was **not observed on 2026-11-25** because App Check enforcement blocked the only cloud step.

### Recorded results (2026-12-01, deployed app, real SDK)

Production build at `https://shielddesk-eta.vercel.app`, headless Chromium, real Firebase AI Logic call through the approval flow (synthetic document, default redactions):

| Step | Mode | Observed source | Network | Outcome |
|---|---|---|---|---|
| B | `only_in_cloud` | `IN_CLOUD` | `exchangeDebugToken` 200 (x4, limited-use) → `generateContent` **200** | success — real cloud completion using placeholders (`[NAME_1]`, `[IBAN_1]`, `[CARD_1]`, `[SECRET_1]`, `[IP_1]`) |

`IN_CLOUD` is now observed for `ONLY_IN_CLOUD`. The earlier 401 was replay protection rejecting session tokens; see **Replay protection** above. No console errors and no unapproved text in the request.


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
