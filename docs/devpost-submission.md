# Devpost submission — paste-ready copy

Companion to `docs/submission.md` (deadlines, requirements, pre-submit checks).
Claims are limited to what the repository demonstrates: three modes observed
`ON_DEVICE`, no observed `IN_CLOUD` run, fail-closed behaviour covered by tests.

Replace `<...>` placeholders before submitting.

---

## Step 2 — Project overview

**Project name**

```
ShieldDesk
```

**Elevator pitch** (189 / 200 chars)

```
A privacy-first document workspace: scan text on your device, approve the exact sanitized payload, then run Firebase AI Logic in the cloud — with the inference source observed, not assumed.
```

**Thumbnail** — upload `docs/screenshots/devpost-thumbnail.png` (1620×1080, 232 KB).
Regenerate from any current screenshot with:

```bash
ffmpeg -y -i docs/screenshots/14-editor-findings.png \
  -vf "scale=1620:1080:force_original_aspect_ratio=decrease,pad=1620:1080:(ow-iw)/2:(oh-ih)/2:color=0xf8fafc" \
  -frames:v 1 docs/screenshots/devpost-thumbnail.png
```

Scaling into a 3:2 frame keeps the whole UI; cropping 16:9 to 3:2 clips the
sidebar or the findings panel mid-word. The card shows the honest
`App Check token_failed` pill — that is the state the app reports.

---

## Step 3 — Project details

### "About the project" (single markdown field — paste everything below)

```markdown
## Inspiration

Cloud AI is genuinely useful for contract review, and completely off-limits for the documents that need it most. A paralegal reviewing a vendor agreement cannot paste client names, an IBAN, and an API key someone left at the bottom into a chat box. "Redact it first" tools ask you to trust a scan you never see, and none of them tell you where the model finally ran.

Firebase AI Logic's hybrid inference gave us a way to make the privacy boundary a load-bearing, observable part of the product instead of a promise: run raw text only on-device, send only a payload the user approved, and display the inference source the SDK actually reported.

## What it does

1. **Scan locally.** Deterministic detectors find emails, phone numbers, IBANs (mod-97), payment cards (Luhn), SSNs, credentials, IPv4/IPv6, PEM private keys, bearer tokens, dates of birth, heuristic names, custom terms and user regex. When an on-device model is available it proposes extra spans; every proposal must be an exact substring of the document or it is discarded.
2. **Review and lock.** Each finding carries type, severity, source and detector provenance. Credentials, cards, IBANs and SSNs are **locked**: un-redacting one requires typing `UNLOCK`, which is written to the audit log.
3. **Approve the exact payload.** The sanitized text is shown byte for byte with its SHA-256. Approval binds **hash + document revision + 10-minute expiry + single-use nonce**. Editing one character invalidates it.
4. **Analyze in the cloud through one gateway.** Every AI call in the product goes through `runInferenceRequest()`. Only an approved payload can reach `ONLY_IN_CLOUD`; `prefer_*` modes are restricted to sanitized or user-declared non-sensitive text.
5. **Show where inference really ran.** The Inspector displays requested mode versus **observed source** (`ON_DEVICE` / `IN_CLOUD`), latency, model, status and the full lifecycle for a request ID. A missing or unexpected source makes the run untrusted and its output is discarded.
6. **Fail closed, and count it.** Expired or mutated approvals, missing App Check tokens and unavailable local models block the request instead of falling back. Blocked transmissions are counted in Overview and Audit.

## How we use Firebase AI Logic

All four `InferenceMode`s are used deliberately, not as a demo toggle:

| Mode | Where it is used | Content it may see |
|---|---|---|
| `ONLY_ON_DEVICE` | Local scan assist, local summary | Raw text, never leaves the device |
| `PREFER_ON_DEVICE` | Playground, Inspector lab | Sanitized or declared non-sensitive only |
| `PREFER_IN_CLOUD` | Playground, Inspector lab | Sanitized or declared non-sensitive only |
| `ONLY_IN_CLOUD` | Approved cloud analysis | The hash-bound approved payload |

`getGenerativeModel(ai, { mode: InferenceMode.X })` → `generateContent()` → `result.response.inferenceSource` → normalized to `ON_DEVICE` / `IN_CLOUD` / `UNKNOWN` → compared against what the mode is allowed to return → persisted on the run. Requested mode and observed source are both shown; only the observed value is treated as truth.

App Check is initialized before any model is created and re-probed at dispatch; cloud runs require `token_ok` or they are blocked. Anonymous Auth scopes the optional metadata backend without collecting identity. Remote Config carries non-sensitive flags and limits with in-code defaults.

## How we built it

React 19 + TypeScript (strict) + Vite + Tailwind 4, over a pure domain core:

- `privacy/` — detectors, normalization with an NFC offset map, overlap merge, placeholder assignment, payload builder, approval, re-identification. No network, no Firebase, no `any`.
- `inference/` — the only layer allowed to import `firebase/*`.
- `storage/` — IndexedDB via Dexie. Raw text and the placeholder map live here and nowhere else; the map is memory-only by default.
- Optional Express + PostgreSQL service that stores run and audit metadata only (no raw-text column, no title column, no mapping table).

ESLint enforces the layering: Firebase imports outside `inference/` fail the build, hard-coded `gemini-*` strings fail, logging document-derived values fails. 247 Vitest tests cover approval binding, router policy across mode × sensitivity, gateway ordering (the nonce is marked used *before* dispatch), storage sentinel sweeps and detector fixtures. Playwright covers the demo path, the fail-closed path, and a no-network assertion for local runs.

## Challenges we ran into

- **Making "observed" mean something.** The web SDK reports lowercase `on_device` / `in_cloud`; we normalize both spellings, treat anything else as `UNKNOWN`, and mark `ONLY_ON_DEVICE` runs untrusted unless the source is confirmed. The source is never inferred from latency.
- **Approval is a race, not a form.** Hash, revision, expiry and a single-use nonce are checked on every dispatch, the nonce is consumed before the network call, and the payload hash is recomputed at send time. A failed call needs a new approval — that is said in the UI, not just in the tests.
- **App Check on the web is the sharp edge.** Enforcement is mandatory for AI Logic now. A local `getToken()` success only proves a token can be minted; the AI backend still returned `401 — Firebase App Check token is invalid` for the deployed origin, and each Playwright context mints its own debug token. The gateway blocks, with no retry loop and no fallback. We published that instead of simulating a cloud run.
- **Capability honesty.** Chrome reported the on-device model as `downloadable` while the SDK could already prepare and run it. We keep `ONLY_ON_DEVICE` blocked until the state is genuinely `available` or the user runs "Prepare local model" — conservative on purpose.

## Accomplishments we're proud of

- **Real hybrid inference, not a router costume.** On the demo machine three modes observed `ON_DEVICE` (1.0–2.5 s), including a `prefer_in_cloud` request the SDK answered on-device — displayed as observed, not as requested. The cloud path was blocked by App Check and reported as blocked.
- **The privacy boundary is testable.** An e2e run with request interception asserts zero AI network requests during a local-only run; a 60-document labelled corpus of prose clauses with 381 ground-truth entities gives a redaction leak rate of **2.6%** — every residual value traced to a listed detector miss — with per-type precision, recall and false-positive counts published.
- **One coherent lifecycle.** Workspace, Privacy Firewall and Inspector share one typed request record, so you can follow a single request from creation to observed execution.
- **A product, not a proof of concept.** Landing, workspace stepper, payload preview, approval countdown, result, inspector, audit, benchmark, settings, light/dark themes, keyboard navigation, a working 390 px layout.

## What we learned

- Hybrid inference is a **data-flow control** first and a cost optimisation second. The interesting question is not "which model is faster" but "what is allowed to leave, and who said so".
- For redaction, deterministic code plus a human decision beats a model judgement. The model may suggest; it never decides.
- Honesty is a feature. Publishing the unregistered App Check token, the unavailable local model and the missed precision targets made the Inspector and Benchmark pages more convincing, not less.

## What's next for ShieldDesk

Chunking for long documents, PDF/DOCX parsing inside a worker, per-organisation policy packs, local embeddings for retrieval, and an Android client sharing the same domain core.

## Honest limitations

- **Cloud inference on the deployed URL is blocked by App Check.** The debug token for the deployed origin is not registered, so `ONLY_IN_CLOUD` returns `401 — Firebase App Check token is invalid`. The gateway blocks fail-closed and the UI says so. The demo shows real `ON_DEVICE` runs plus that fail-closed moment; no cloud run is claimed as observed.
- **On-device inference on the web** requires desktop Chrome 148+ with the Prompt API model downloaded and hardware meeting Chrome's requirements. Capability is probed at runtime, never assumed.
- **Detectors are rules, not an oracle.** Regex plus checksums, with measurable false negatives; names are heuristic. On the labelled corpus the recall targets are missed for email (94%) and IBAN (88%) because of adversarial formatting — a line-wrapped IBAN and a zero-width character inside a domain — and IPv4 precision is 80% because version strings such as `2.10.14.3` look like addresses. The Benchmark page lists each miss and each false positive rather than hiding them.
- **Placeholders preserve document structure**, so layout still leaks. The placeholder map is memory-only by default and lost on reload.
- **No OCR, no PDF/DOCX parsing, no chunking, no multi-user collaboration** in the MVP; text input only, with a payload size cap.
- **Not a compliance certification.** No HIPAA/GDPR claim, no guaranteed anonymisation.
- The optional metadata backend stores no raw text, no titles and no mapping table; the frontend works fully without it.

## Try it

Open the live demo, **Workspace → Load sample document → Scan locally**, review the findings, open **Payload**, **Approve this payload**, then **Run cloud analysis**. Open **Inspector** to compare requested mode with observed source, and edit one character afterwards to watch the approval die and the run be blocked.

No account is needed. If the on-device model is unavailable, Settings reports that truthfully and local-only runs are blocked rather than silently sent to the cloud; rule-based scanning still works.
```

### Built with (tags, ≤25)

```
react, typescript, vite, tailwind css, firebase, firebase ai logic, gemini, gemini nano, app check, firebase auth, remote config, indexeddb, dexie, express, postgresql, zod, vitest, playwright, dompurify, node.js
```

### "Try it out" links

| Link | Value |
|---|---|
| Live demo | `<VERCEL_URL>` |
| Source code | https://github.com/habte-selassie27/shielddesk |
| Video | `<YOUTUBE_URL>` |

Confirm the Vercel URL serves the current build (the `…-habteselassies-projects.vercel.app` preview address in `DEPLOYMENT.md` may be stale) and open it in a logged-out profile before pasting.

### Image gallery (up to 15, 3:2, ≤5 MB)

Upload in this order from `docs/screenshots/devpost/`:

| # | File | Shows |
|---|---|---|
| 1 | `01-14-editor-findings.png` | Workspace: vendor agreement, 6 findings, locked secrets, stepper |
| 2 | `02-15-privacy-before-after.png` | Payload tab: original vs sanitized text, SHA-256, no raw value in the outbound text |
| 3 | `03-16-privacy-firewall.png` | Privacy Firewall: detection, policy choice, transmission control |
| 4 | `04-17-inspector-lab.png` | Inference Inspector + Hybrid Lab: requested vs observed source |
| 5 | `05-18-overview-lifecycle.png` | Overview: run lifecycle and blocked-transmission counts |
| 6 | `06-13-workspace-documents.png` | Workspace: documents stored only in this browser |

These are 16:9 screenshots scaled into a 3:2 frame with a matching background, so
nothing is clipped. Do **not** upload `01-landing.png` / `10-landing-dark.png`:
they predate the current landing page.

### Demo video

YouTube, public or unlisted without a password, ≤3 minutes evaluated. Script and
timings: `AGENTS.md` Part 16.1. Record the real fail-closed moment rather than a
simulated cloud answer.

---

## Step 4 — Additional info

### Form fields

| Field | Value |
|---|---|
| Submitter type | Individual |
| Submitter country of residence | Ethiopia |
| Organization name (if applicable) | leave blank if accepted; otherwise `N/A` |
| What date did you start this project? (MM-DD-YY) | `11-25-26` (first commit in the public repo is 2026-11-25) |
| Is your project new, or did it exist before Nov 11, 2026 | **New** |
| If it existed before, explain what already existed | leave blank — nothing predates the submission period |
| Which Platform(s) did you use to build your project? | **Web (Chrome)** only |
| Firebase products used | AI Logic, App Check, Authentication, Remote Config, Firestore |
| Working demo URL | `https://shielddesk-eta.vercel.app` (public alias, no Vercel login) |
| Open-source license URL | `https://github.com/habte-selassie27/shielddesk/blob/master/LICENSE` |

Do not tick Android or iOS: only the web client exists, and a platform claim the
repo cannot show is the fastest way to lose credibility with a technical judge.

### Explain how your project meets the main technology requirement

ShieldDesk's inference layer is Firebase AI Logic, and hybrid inference is the
product's privacy mechanism rather than a cost setting.

Every AI call — local scan assist, cloud analysis, the Playground, the Inspector
lab — goes through one gateway (`runInferenceRequest`) that maps our four internal
modes onto the SDK's `InferenceMode` values (`ONLY_ON_DEVICE`, `PREFER_ON_DEVICE`,
`PREFER_IN_CLOUD`, `ONLY_IN_CLOUD`), calls `generateContent`, then reads
`result.response.inferenceSource` and normalizes it to `ON_DEVICE` / `IN_CLOUD` /
`UNKNOWN`. That observed value is what the UI shows and what a run is judged by: a
local-only run whose source is not observed on-device is marked untrusted and its
output is discarded. There is no simulated router. Raw text may only reach
`ONLY_ON_DEVICE`; `ONLY_IN_CLOUD` only receives a user-approved payload bound to its
SHA-256, document revision, expiry and single-use nonce. App Check is initialized
before any model is created and required at dispatch, so unverified calls fail
closed and are counted as blocked transmissions.

Recorded evidence from the demo machine: three modes observed `ON_DEVICE` (1.0–2.5 s)
in desktop Chrome, including a `prefer_in_cloud` request the SDK answered on-device.
The cloud path was refused with HTTP 401 because the deployed origin's App Check
token is not registered; that blocked run is shown in the Inspector rather than
simulated.

### Testing instructions for judges

No account or credentials are required — the app signs in anonymously.

1. Open <https://shielddesk-eta.vercel.app> in a desktop Chrome window.
2. **Workspace → Load sample document → Scan locally.** Findings appear with type,
   severity, detector provenance and source.
3. Try to un-redact the API key finding: it is locked and requires typing `UNLOCK`,
   which is written to the audit log.
4. Open **Payload** — the exact bytes that would be sent, plus the SHA-256 — then
   **Approve this payload**.
5. **Run cloud analysis.** On the deployed origin this is blocked: the App Check
   debug token for the deployment is not registered, so the call returns 401 and the
   gateway fails closed. That is the expected path, not a crash — check **Inspector**
   and **Audit** for the blocked run.
6. Edit one character in the document after approving to watch the approval die and
   the run be blocked; the blocked counter in **Overview** increments.
7. **Playground** runs all four modes on text you declare non-confidential, showing
   requested mode beside the observed source.
8. **Settings → Capability** reports the real on-device state for the judge's machine.
   If the model is unavailable, local-only runs are blocked rather than sent to the
   cloud, and rule-based scanning, payload, approval, audit and Benchmark still work.

On-device inference requires desktop Chrome 148+ with the Prompt API model
downloaded and hardware that meets Chrome's requirements.

### Which Firebase products did you use, and how?

**Firebase AI Logic (Gemini Developer API backend)** — the product's inference
layer, used through all four modes (table above). The observation path and the
policy that decides which mode may see which content are described above.

**App Check** — initialized before any model is created, re-probed at dispatch.
Cloud runs require `token_ok`; otherwise they are blocked fail-closed.

**Authentication** — anonymous sign-in, so the optional metadata backend can
scope runs to a user without collecting identity.

**Remote Config** — non-sensitive flags and limits (character caps, approval
TTL, feature switches), with in-code defaults so the app works if the fetch
fails.

**Cloud Firestore** — optional, write-behind sync of run metadata under
`users/{uid}/runs/{runId}` using an explicit allowlist (`frontend/src/inference/sync.ts`).
No text field exists in the synced shape by construction: mode, observed source,
status, latency, payload hash and character counts only.

### Where the code calls Firebase AI Logic

| What | File | Function |
|---|---|---|
| App + App Check + AI init | `frontend/src/inference/firebaseClient.ts` | `getFirebaseApp`, `initAppCheck` |
| Hybrid model construction | `frontend/src/inference/modes.ts` | `createModel`, `initializeOnDevice` |
| Single request door (all modes) | `frontend/src/inference/gateway.ts` | `runInferenceRequest` |
| Approved cloud analysis | `frontend/src/inference/gateway.ts` → `adapter.ts` | `runCloudAnalysis`, `runApprovedCloud` |
| Playground (four modes) | `frontend/src/pages/Playground.tsx` → `gateway.ts` | `runInferenceRequest` |

Verify locally:

```bash
grep -rn "firebase/ai" frontend/src/inference
```

### How to run / test (for judges)

README section "How to test (60 seconds)", plus `DEPLOYMENT.md` for the build and
environment variables.

### What's still broken

The "Honest limitations" section of the project story above is the full answer.
The two a judge will hit first: cloud inference on the deployed URL is blocked
by an unregistered App Check token, and on-device inference needs desktop
Chrome 148+ with the model downloaded.

### Anything else judges should know

- The Inspector's "application-level evidence, not attestation" note is
  deliberate: the source comes from the SDK response and the app's own
  lifecycle record, and we say exactly that.
- Blocked transmissions are counted and visible in Overview and Audit — the
  fail-closed path is a first-class screen, not an error toast.
- Demo Mode, if used during recording, labels every scripted output "Scripted
  demo output" and never presents it as a real inference source.
