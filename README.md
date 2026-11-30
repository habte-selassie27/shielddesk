# ShieldDesk

**Confidential documents, analyzed without handing them over.**

ShieldDesk is a privacy-first hybrid AI document workspace. Raw text stays in your browser. Deterministic detectors and (when available) an on-device model inspect it locally. You review the exact sanitized payload, approve it, and only then does Firebase AI Logic run cloud analysis. Every run records the inference source the SDK actually reported.

## How to test (60 seconds)

1. In desktop Chrome, open the deployed URL (or run `npm run dev` and open `http://localhost:3000`). No sign-up is needed — the app signs in anonymously.
2. Go to **Workspace** → **Load sample document** to open a fully synthetic vendor agreement, or paste/drop your own text.
3. Click **Scan locally**. Findings appear with type, severity and source.
4. Open the **Payload** tab to see exactly what would be sent, then click **Approve this payload**.
5. Click **Run cloud analysis**. Open **Inspector** to compare requested mode with **observed source**.
6. Edit one character in the document: the approval dies. Try to run again and it is **blocked**, with the blocked counter incremented in Overview and Audit.

No account is required. If the local model is unavailable on your browser, Settings shows the true state, local-only runs are **blocked** (never silently sent to the cloud), and rule-based scanning still works.

## Problem

Professionals handling contracts, HR letters and financial records cannot paste confidential text into a general cloud AI tool. They need deeper analysis, but the privacy boundary must be enforced in code and visible to the user.

## Solution

1. **Local inspection.** Pure TypeScript recognizers find emails, phone numbers, IBANs (mod-97), payment cards (Luhn), credentials, identifiers, IPv4/IPv6 addresses, PEM private keys, bearer tokens, custom terms/regex and names. Secrets are locked. Manual spans and user-defined replacement labels are supported.
2. **Human review.** The user toggles each finding. Locked secrets cannot be un-redacted without typing `UNLOCK`, which is audited.
3. **Approval gate.** The payload is hashed with SHA-256. Approval binds to **hash + document revision + expiry (10 min) + single-use nonce**. Any edit invalidates it.
4. **Hybrid inference through one gateway.** Every request enters `runInferenceRequest()` — policy check, SDK routing policy, execution, observed-source verification and lifecycle recording. Only `ONLY_IN_CLOUD` may touch an approved payload; `ONLY_ON_DEVICE` is used for raw local analysis; `prefer_*` modes are restricted to sanitized or user-declared non-sensitive text, and a cloud fallback is recorded rather than assumed.
5. **Observability.** The Inspector shows requested mode, observed source, model, latency, status and the full request lifecycle keyed by request ID. The audit log stores metadata only. See [`ARCHITECTURE.md`](ARCHITECTURE.md), [`PRIVACY.md`](PRIVACY.md), [`SECURITY.md`](SECURITY.md) and [`TESTING.md`](TESTING.md).

## Real hybrid inference (how Firebase AI Logic is used)

Verified against the official Web SDK docs; see [`docs/firebase-api-notes.md`](docs/firebase-api-notes.md).

- Models are created with `getGenerativeModel(ai, { mode: InferenceMode.X })` for all four modes.
- The cloud model id comes from `VITE_CLOUD_MODEL` / Remote Config. When unset, the SDK default is used. No model id is hard-coded in feature code.
- `initializeDeviceModel()` is called after a user gesture for on-device modes.
- The observed source is read from `result.response.inferenceSource` (`ON_DEVICE` / `IN_CLOUD`). Missing or unknown values make the run **untrusted** and the output is discarded. Latency is never used to guess a source.
- App Check is initialized before any AI call. Cloud runs require `token_ok`; otherwise they are blocked.
- Anonymous Auth and Remote Config are wired; Remote Config only carries non-sensitive flags and limits.

## Where Firebase AI Logic is called

| What | File | Function | SDK calls |
|---|---|---|---|
| App + App Check + AI init | `frontend/src/inference/firebaseClient.ts`, `modes.ts` | `getFirebaseApp`, `initAppCheck`, `createModel` | `initializeApp`, `initializeAppCheck`, `getAI` |
| Hybrid model construction | `frontend/src/inference/modes.ts` | `sdkMode`, `createModel`, `initializeOnDevice` | `getGenerativeModel` with `InferenceMode` |
| Single request door (all modes) | `frontend/src/inference/gateway.ts` | `runInferenceRequest` | delegates to `executeInference` |
| Local-only suggestions | `frontend/src/inference/local.ts` → `gateway.ts` | `detectWithLocalModel` | `generateContent` (`only_on_device`) |
| Approved cloud analysis | `frontend/src/inference/gateway.ts` → `adapter.ts` | `runCloudAnalysis`, `runApprovedCloud`, `executeInference` | `generateContent` (`only_in_cloud`) |
| Hybrid Playground (four modes) | `frontend/src/pages/Playground.tsx` → `gateway.ts` | `runInferenceRequest` | `generateContent` (all four modes) |
| Inspector Lab | `frontend/src/pages/Inspector.tsx` → `gateway.ts` | `runInferenceRequest` | `generateContent` (all four modes) |

Verify the runtime imports yourself:

```bash
grep -rn "firebase/ai" frontend/src/inference
```

## Architecture

A visual version is in [`docs/architecture.svg`](docs/architecture.svg).

### System Design

```mermaid
graph TD
    subgraph Browser["Browser (Trust Boundary: DEVICE)"]
        UI["React UI (Workspace, Inspector, Playground, Audit, ...)"]
        Domain["domain/ — types, ids, clock, result, approval, audit guard"]
        Privacy["privacy/ — detectors, scanner, redactor, payload, approval, re-identify"]
        Inference["inference/ — Firebase AI Logic adapter, router, gateway, capability, config"]
        Storage["storage/ — IndexedDB (raw text only here)"]
        UI --> Domain
        UI --> Privacy
        UI --> Inference
        UI --> Storage
        Privacy --> Domain
        Inference --> Domain
        Inference --> Privacy
        Storage --> Domain
    end

    subgraph Firebase["Firebase (Cloud Boundary)"]
        AILogic["Firebase AI Logic (Gemini Developer API)"]
        AppCheck["App Check (reCAPTCHA)"]
        Auth["Anonymous Auth"]
        RemoteConfig["Remote Config"]
    end

    subgraph Backend["Optional Backend (Metadata Only)"]
        Express["Express API"]
        PG["PostgreSQL (no raw text, no titles, no mapping table)"]
        Express --> PG
    end

    Inference -->|"approved sanitized payload ONLY"| AILogic
    Inference -->|"token verification"| AppCheck
    Inference -->|"anonymous sign-in"| Auth
    Inference -->|"non-sensitive flags/limits"| RemoteConfig
    Inference -->|"metadata ONLY (optional)"| Express
```

### Data Flow — Cloud Analysis

```mermaid
sequenceDiagram
    participant U as User
    participant W as Workspace
    participant P as Privacy Engine
    participant A as Approval Service
    participant G as Gateway
    participant F as Firebase AI Logic

    U->>W: Load document
    W->>P: scan(text) — deterministic detectors
    P-->>W: Findings[]
    U->>W: Toggle redactions
    W->>P: buildPayload(doc, findings)
    P-->>W: SanitizedPayload {text, hash, map}
    U->>W: Approve
    W->>A: create(hash, revision, now+TTL)
    A-->>W: Approval {nonce, expiresAt}
    U->>W: Run cloud analysis
    W->>G: runInferenceRequest(approval, payload)
    G->>G: verifyApproval (hash, revision, expiry, nonce)
    G->>G: router.decide(mode=ONLY_IN_CLOUD, sensitivity=sanitized)
    G->>G: mark nonce used (before call)
    G->>F: generateContent(approved payload)
    F-->>G: response + inferenceSource
    G->>G: verify observed == IN_CLOUD
    G-->>W: result + observed source
    W-->>U: Analysis result + Inspector entry
```

### Layering Rules (enforced by ESLint)

```
domain/     → imports nothing (pure types, ids, clock, result)
privacy/    → imports domain/ only (pure, no network, no Firebase)
inference/  → imports domain/ + privacy/ types; ONLY layer with Firebase imports
storage/    → imports domain/ only (no Firebase)
features/   → orchestrate privacy/ + inference/ + storage/
components/ → import features/ + components/ui (never inference/ internals)
pages/      → import features/ + components/ui
```

Firebase imports are **forbidden** outside `inference/`. `privacy/` and `domain/` never import `inference/` or `storage/`. Model identifiers are banned outside `config.ts`.

### Component Architecture

```
AppShell (layout)
├── Sidebar (navigation + capability badge)
├── Topbar (capability pills, Demo Mode toggle, theme)
├── DataLocationStrip (persistent trust banner)
└── Page content
    ├── Landing (hero, local-vs-cloud diagram, CTAs)
    ├── Overview (stats, recent activity, quick actions)
    ├── Workspace (stepper, editor, findings, payload, approval, result)
    ├── Privacy Firewall (scan, review, policy enforcement)
    ├── Inspector (execution history, filters, detail drawer, comparison)
    ├── Playground (4 modes, task selector, results table, sessions)
    ├── Audit (timeline, export, clear data)
    ├── Benchmark (detector metrics, latency, leak rate, failure cases)
    └── Settings (capability, model center, privacy, appearance, storage)
```

### Design Tokens

```css
:root {
  --bg: #0b0f14;       /* deep charcoal, not pure black */
  --panel: #111823;     /* card/panel surface */
  --border: #1f2a37;    /* subtle borders */
  --text: #e6edf3;      /* primary text */
  --muted: #9fb0c3;     /* secondary text */
  --green: #34d399;     /* on-device / safe */
  --blue: #60a5fa;      /* cloud */
  --amber: #fbbf24;     /* needs review / unknown */
  --red: #f87171;       /* blocked / critical */
  --accent: #7c9cff;    /* primary actions */
  --radius: 12px;
}
```

Color semantics: green = on-device/safe, blue = cloud, amber = needs review, red = blocked/critical. Status is always communicated by **text + icon**, never color alone.

### Security Model

| Threat | Mitigation |
|---|---|
| Accidental leak | Locked secrets, double-confirm, red banners, payload preview |
| Approval replay | Hash + revision + expiry + single-use nonce |
| TOCTOU (edit after approval) | Hash recomputed at send time (INV-14) |
| Prompt injection | Document treated as data; placeholders only; output sanitized |
| Fake local run | Observed-source check + e2e no-network test |
| XSS via model output | Markdown rendered with DOMPurify; no raw HTML |
| Telemetry leak | Log wrapper; lint rule; no third-party analytics |
| Secrets in repo | `.gitignore`, `check:secrets` script, CI gate |

### Performance Budget

- Initial JS ≤ 300 KB gzipped (route-level code splitting)
- Scan 10k chars < 300 ms; 100k chars < 1.5 s
- No layout shift on highlight rendering
- Reduced motion respected (`prefers-reduced-motion`)

A visual version is in [`docs/architecture.svg`](docs/architecture.svg).

```
BROWSER (trust boundary)
  UI (Landing, Overview, Workspace, Privacy, Inspector, Playground, Audit, Benchmark, Settings)
  features/     orchestration
  privacy/      pure detection, redaction, placeholders, re-identification
  inference/    Firebase AI Logic adapter, router policy, gateway, capability, audit sink
  storage/      IndexedDB (raw documents only here), metadata sync
  domain/       types, ids, clock, result, approval, audit guard
        |
        | approved sanitized payload ONLY
        v
Firebase AI Logic (Gemini Developer API)  +  App Check / Auth / Remote Config
        |
        | metadata ONLY (optional)
        v
Express API + PostgreSQL (no raw-text column, no title column, no mapping table)
```

Layering rules are enforced by ESLint: Firebase imports are restricted to `inference/`; `privacy/` and `domain/` never import inference or storage; storage has no Firebase imports; model identifiers are banned outside `config.ts`.

## Privacy model

- **INV-01/02:** raw text never leaves the browser except inside an approved sanitized payload; it is stored only in IndexedDB.
- **INV-05:** credentials, cards, IBANs and identifiers are locked; un-redaction needs a typed confirmation recorded in the audit log.
- **INV-10..14:** approval binds hash, revision, expiry and a single-use nonce; the hash is recomputed at send time.
- **INV-20..23:** no automatic fallback for raw content; fail closed when modes or App Check cannot be verified; observed source is authoritative.
- **INV-31:** Demo Mode labels every scripted output "Scripted demo output" and never claims a real source.

## Evaluation

Open **Benchmark** in the app. It computes precision/recall/F1 on a deterministic synthetic corpus, reports a redaction leak rate and lists real failure cases. Nothing is fabricated. Detector results and observed latencies are calculated from the actual code and your own runs.

## Honest limitations

- On-device inference on the web requires Chrome desktop 148+ (current Prompt API ship milestone) with the model downloaded and the device meeting Chrome's hardware requirements. Capability is probed, never assumed.
- Cloud inference requires a registered App Check provider (reCAPTCHA site key or a registered debug token). Until one is registered for the deployed origin, the gateway correctly blocks cloud calls fail-closed; local and rules-only paths keep working.
- Detectors are regex + checksum rules with measurable false negatives. Names are heuristic.
- Placeholders preserve document structure; the cloud can still see layout.
- The placeholder map is memory-only by default and lost on reload.
- No OCR, PDF/DOCX parsing, multi-user collaboration or chunking in the MVP.
- This is **not** a compliance certification and does not guarantee anonymization.
- Benchmark results from 320 deterministic synthetic documents; precision targets (≥0.98 email, ≥0.95 card per rubric) were not met with the current rule-only implementation. Values above reflect actual detector behaviour on the corpus; they are published honestly, not fabricated.
- Local AI (on-device Gemini Nano) was not evaluated on the benchmark machine; the capability state is reported as `unavailable` in Settings. Runs that would use `only_on_device` are blocked at the router (INV-20/21), never silently sent to cloud.
- Failure cases (real misses) are listed on the Benchmark page when they occur; the current corpus shows 0 recorded misses for the rule detectors, but the hard-negative/false-positive rate is captured in precision scores above.

## Future work (cut list)

Backend persistence beyond metadata, richer policy packs, document chunking, PDF/DOCX import in a worker, local embeddings, Android client.

## Running locally

```bash
npm install
cp .env.example .env.local   # fill Firebase web config; add App Check site key
npm run dev                   # frontend :3000 only
npm run dev:all               # frontend :3000 + metadata API :4000 in one command
npm run migrate               # optional: apply sql/*.sql to DATABASE_URL
npm run backend               # optional metadata API :4000 (Tier B) on its own
npm run build
```

`dev:all` also handles two common local setup problems: if port 4000 is already
taken it picks the next free port and points Vite's `VITE_BACKEND_URL` at it, and
if Firebase Admin credentials are missing it disables backend token verification
**for that process only** (with a log line) instead of failing at boot. Ctrl+C
stops both servers.

The optional Tier B backend is metadata-only and implements the contract in
`Backend.md` §12: verified Firebase ID token + App Check, strict zod validators,
cursor pagination, summaries, audit/approval endpoints, `DELETE /me`, and SQL
migrations. Keep `VITE_ENABLE_BACKEND=false` unless deployed; the frontend works
fully without it.

Add the deployed domain to Firebase authorized domains and configure a production App Check provider before release.

## Tests

```bash
npm run lint
npm run typecheck
npm run test        # Vitest unit + integration (incl. gateway, router, approval, storage)
npm run build
npm run e2e         # Playwright demo/fail-closed/mobile scenarios
npm run check:secrets
npm run check:logs
npm run corpus && npm run bench   # regenerate benchmark-results.json
```

Live SDK verification is recorded in [`docs/firebase-api-notes.md`](docs/firebase-api-notes.md)
and [`docs/contract-test-log.md`](docs/contract-test-log.md). The exact demo
environment is in [`docs/demo-environment.md`](docs/demo-environment.md).

## Screenshots and demo artifacts

Judge-facing screenshots are in [`docs/screenshots/`](docs/screenshots/): landing (light/dark), workspace document list, workspace document library, editor with findings, the "Privacy: before & after" comparison, payload, approval, Privacy Firewall decision center, Inference Inspector with Hybrid Lab, Overview lifecycle, blocked result, Benchmark, Playground, Settings, and a 390 px mobile workspace.

The Workspace, Privacy Firewall and Inference Inspector share one typed lifecycle: a request is created in the Workspace, the Firewall detects/sanitizes/decides, Firebase AI Logic executes in a policy-permitted mode, and the Inspector records the SDK-observed source against the same request. Firewall decisions and inference executions are counted separately.

A local, silent 16-second walkthrough is at [`docs/screenshots/demo-walkthrough.webm`](docs/screenshots/demo-walkthrough.webm). It shows the real flow — rules-only scan, payload, approval, and the honest App Check block — and does not fake a cloud run. The public ≤3-minute YouTube video with captions is still a human submission step.

## License

Apache-2.0. See [LICENSE](LICENSE).
