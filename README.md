# ShieldDesk

**Confidential documents, analyzed without handing them over.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-shielddesk--eta.vercel.app-34d399?style=for-the-badge&logo=vercel&logoColor=white)](https://shielddesk-eta.vercel.app/)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue?style=for-the-badge)](LICENSE)
[![Firebase AI Logic](https://img.shields.io/badge/Firebase-AI%20Logic-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebase.google.com/docs/ai-logic)

ShieldDesk is a privacy-first hybrid AI document workspace built for **BuildHybridAI 2026**. Raw text stays in the browser. Deterministic detectors and (when available) an on-device model inspect it locally. You review the exact sanitized payload, approve it, and only then does Firebase AI Logic run cloud analysis. Every run records the inference source the SDK actually reported — **observed, not assumed**.

> **Live app:** [https://shielddesk-eta.vercel.app/](https://shielddesk-eta.vercel.app/)

---

## How to test (60 seconds)

1. Open the live app: **[https://shielddesk-eta.vercel.app/](https://shielddesk-eta.vercel.app/)** (desktop Chrome recommended). No sign-up needed — anonymous auth is used.
2. Go to **Workspace** → **Load sample document** to open a fully synthetic vendor agreement, or paste/drop your own text.
3. Click **Scan locally**. Findings appear with type, severity, and source (rule/local AI).
4. Open the **Payload** tab to see the exact sanitized text that would be sent, then click **Approve this payload**.
5. Click **Run cloud analysis**. Open **Inspector** to compare requested mode with **observed source**.
6. Edit one character in the document: the approval dies. Try to run again and it is **blocked**, with the blocked counter incremented in Overview and Audit.

**If local AI is unavailable:** Settings shows the true capability state. Local-only runs are blocked (never silently sent to cloud), and rule-based scanning still works. The app degrades honestly.

---

## The problem

Professionals handling contracts, HR letters, and financial records cannot safely paste confidential text into a general cloud AI tool. They need deeper analysis, but the privacy boundary must be enforced in code and visible to the user.

## The solution

| Step | What happens | Trust boundary |
|---|---|---|
| **1. Local inspection** | Deterministic detectors find emails, phones, IBANs (mod-97), cards (Luhn), credentials, identifiers, IPs, PEM keys, bearer tokens, custom terms, and names. Secrets are locked. | Device only |
| **2. Human review** | User toggles each finding. Locked secrets cannot be un-redacted without typing `UNLOCK`, which is audited. | Device only |
| **3. Approval gate** | Payload is hashed (SHA-256). Approval binds to **hash + document revision + expiry (10 min) + single-use nonce**. Any edit invalidates it. | Device only |
| **4. Hybrid inference** | Every request goes through `runInferenceRequest()` — policy check, SDK routing, execution, observed-source verification, lifecycle recording. Only approved sanitized payloads can go to cloud. | Cloud sees approved payload only |
| **5. Observability** | Inspector shows requested mode, observed source, model, latency, status, and full lifecycle by request ID. Audit stores metadata only. | Metadata only |

---

## Real hybrid inference (Firebase AI Logic)

This is **real Firebase AI Logic hybrid inference**, not a simulated router. Verified against the official Web SDK; see [`docs/firebase-api-notes.md`](docs/firebase-api-notes.md).

- **All four modes used intentionally:** `ONLY_ON_DEVICE`, `PREFER_ON_DEVICE`, `PREFER_IN_CLOUD`, `ONLY_IN_CLOUD`.
- **SDK-driven execution:** Models are created with `getGenerativeModel(ai, { mode: InferenceMode.X })`.
- **Observed source is truth:** Read from `result.response.inferenceSource` (`ON_DEVICE` / `IN_CLOUD`). Missing/unknown makes the run **untrusted** and output is discarded. Latency is never used to guess source.
- **App Check enforced:** Initialized before any AI call. Cloud runs require `token_ok`; otherwise blocked. Because this project enforces App Check **replay protection** for AI Logic, the AI instance is created with `useLimitedUseAppCheckTokens: true`, so every request carries a freshly minted single-use token instead of a cached session token. See [`docs/firebase-api-notes.md`](docs/firebase-api-notes.md#replay-protection-session-tokens-are-rejected-2026-12-01).
- **Config-driven models:** Cloud model comes from `VITE_CLOUD_MODEL` / Remote Config. No model IDs hard-coded in feature code.
- **Anonymous Auth + Remote Config:** Wired for safe runtime configuration (non-sensitive flags/limits only).

### Where Firebase AI Logic is called

| What | File | Function | SDK calls |
|---|---|---|---|
| App + App Check + AI init | `frontend/src/inference/firebaseClient.ts`, `modes.ts` | `getFirebaseApp`, `initAppCheck`, `createModel` | `initializeApp`, `initializeAppCheck`, `getAI` |
| Hybrid model construction | `frontend/src/inference/modes.ts` | `sdkMode`, `createModel`, `initializeOnDevice` | `getGenerativeModel` with `InferenceMode` |
| Single request door (all modes) | `frontend/src/inference/gateway.ts` | `runInferenceRequest` | delegates to `executeInference` |
| Local-only suggestions | `frontend/src/inference/local.ts` → `gateway.ts` | `detectWithLocalModel` | `generateContent` (`only_on_device`) |
| Approved cloud analysis | `frontend/src/inference/gateway.ts` → `adapter.ts` | `runCloudAnalysis`, `runApprovedCloud`, `executeInference` | `generateContent` (`only_in_cloud`) |
| Hybrid Playground (four modes) | `frontend/src/pages/Playground.tsx` → `gateway.ts` | `runInferenceRequest` | `generateContent` (all four modes) |
| Inspector Lab | `frontend/src/pages/Inspector.tsx` → `gateway.ts` | `runInferenceRequest` | `generateContent` (all four modes) |

Verify runtime imports yourself:

```bash
grep -rn "firebase/ai" frontend/src/inference
```

---

## Architecture

A visual version is in [`docs/architecture.svg`](docs/architecture.svg).

### System design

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

### Data flow — cloud analysis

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

### Layering rules (enforced by ESLint)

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

---

## Privacy model

- **INV-01/02:** Raw text never leaves the browser except inside an approved sanitized payload; it is stored only in IndexedDB.
- **INV-05:** Credentials, cards, IBANs, and identifiers are locked; un-redaction needs a typed confirmation recorded in the audit log.
- **INV-10..14:** Approval binds hash, revision, expiry, and a single-use nonce; hash is recomputed at send time.
- **INV-20..23:** No automatic fallback for raw content; fail closed when modes or App Check cannot be verified; observed source is authoritative.
- **INV-31:** Demo Mode labels every scripted output "Scripted demo output" and never claims a real source.

See [`PRIVACY.md`](PRIVACY.md), [`SECURITY.md`](SECURITY.md), and [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Evaluation

Open **Benchmark** in the app. It computes precision, recall, F1 and false positives on a labelled corpus of 60 deterministic synthetic documents — prose clauses, adversarial formatting and realistic look-alike text — then reports a redaction leak rate and lists the real misses. Nothing is fabricated: detector numbers come from the shipped scanner, and latencies from your own runs.

## Honest limitations

- On-device inference on the web requires Chrome desktop 148+ (current Prompt API ship milestone) with the model downloaded and device meeting Chrome's hardware requirements. Capability is probed, never assumed.
- Cloud inference requires App Check. On the deployed origin the pinned debug token is registered and cloud runs succeed; without a registered credential (or with an unregistered debug token) the gateway blocks cloud calls fail-closed, and local plus rules-only paths keep working. This project also enforces App Check replay protection, so the SDK must request limited-use tokens (see the App Check note above).
- Detectors are regex + checksum rules with measurable false negatives. Names are heuristic.
- Placeholders preserve document structure; the cloud can still see layout.
- The placeholder map is memory-only by default and lost on reload.
- No OCR, PDF/DOCX parsing, multi-user collaboration, or chunking in the MVP.
- This is **not** a compliance certification and does not guarantee anonymization.
- Benchmark results are from deterministic synthetic documents. With the rule-only implementation, recall targets are missed for email (94%) and IBAN (88%) on adversarial formatting (line-wrapped values, zero-width characters), IPv4 precision is 80% because version strings resemble addresses, and names without a title, salutation or signature cue are not detected at all. Published values reflect actual detector behavior.
- Local AI (on-device Gemini Nano) may be unavailable on the benchmark/demo machine; capability state is reported honestly in Settings. Runs that would use `ONLY_ON_DEVICE` are blocked at the router (INV-20/21), never silently sent to cloud.

## Future work

Backend persistence beyond metadata, richer policy packs, document chunking, PDF/DOCX import in a worker, local embeddings, Android client.

---

## Running locally

```bash
npm install
cp .env.example .env.local   # fill Firebase web config; add App Check site key
npm run dev                   # frontend :3000
npm run dev:all               # frontend :3000 + metadata API :4000
npm run migrate               # optional: apply sql/*.sql to DATABASE_URL
npm run backend               # optional metadata API :4000
npm run build
```

`dev:all` handles common local setup: if port 4000 is taken it picks the next free port and points Vite's `VITE_BACKEND_URL` at it; if Firebase Admin credentials are missing it disables backend token verification **for that process only** (with a log line). Ctrl+C stops both servers.

The optional Tier B backend is metadata-only and implements the contract in `Backend.md` §12: verified Firebase ID token + App Check, strict zod validators, cursor pagination, summaries, audit/approval endpoints, `DELETE /me`, and SQL migrations. Keep `VITE_ENABLE_BACKEND=false` unless deployed; the frontend works fully without it.

## Tests

```bash
npm run lint
npm run typecheck
npm run test          # Vitest unit + integration
npm run build
npm run e2e           # Playwright demo/fail-closed/mobile scenarios
npm run check:secrets
npm run check:logs
npm run corpus && npm run bench
```

Live SDK verification is recorded in [`docs/firebase-api-notes.md`](docs/firebase-api-notes.md) and [`docs/contract-test-log.md`](docs/contract-test-log.md). Demo environment is in [`docs/demo-environment.md`](docs/demo-environment.md).

## UI walkthrough (step by step)

> All screenshots are in [`docs/screenshots/`](docs/screenshots/). Click any image to open full size.

### 1) Landing — understand the privacy boundary

Start at the landing page to see the local-first vs cloud-approved flow.

![ShieldDesk landing page showing the privacy-first hybrid AI document workspace](docs/screenshots/01-landing.png)

### 2) Workspace — load a document and scan locally

Open **Workspace**, load the sample document, and run **Scan locally**. Findings show type, severity, source, and locked secrets.

![Workspace editor with detected sensitive findings and redaction controls](docs/screenshots/02-workspace-findings.png)

### 3) Payload — review the exact sanitized text

Open the **Payload** tab to inspect exactly what would be sent to cloud. Placeholders replace sensitive values; the hash binds the approval.

![Sanitized payload preview showing redacted placeholders and payload hash](docs/screenshots/03-payload.png)

### 4) Approval — bind approval to hash + revision + expiry

Approve the payload. Approval is single-use, time-limited, and tied to the exact payload hash and document revision.

![Approval card showing hash-bound single-use approval with expiry countdown](docs/screenshots/04-approval.png)

### 5) Fail closed — edit invalidates approval

Edit the document after approval: the approval becomes invalid, cloud run is blocked, and the blocked counter increases.

![Blocked result showing fail-closed behavior after document edit invalidates approval](docs/screenshots/05-blocked-result.png)

### 6) Inference Inspector — verify observed source

Open **Inspector** to confirm requested mode vs **observed source** (`ON_DEVICE` / `IN_CLOUD`). The UI reports what the SDK actually observed.

![Inference Inspector showing requested mode, observed source, latency, and run status](docs/screenshots/06-inspector.png)

### 7) Hybrid Playground — compare all four modes

Use **Playground** to test `ONLY_ON_DEVICE`, `PREFER_ON_DEVICE`, `PREFER_IN_CLOUD`, and `ONLY_IN_CLOUD` on non-sensitive/sanitized input.

![Hybrid Playground comparing four Firebase AI Logic inference modes](docs/screenshots/08-playground-modes.png)

### 8) Benchmark — see real detector metrics

Open **Benchmark** for precision/recall/F1, leak-rate checks, and honest failure cases on the synthetic corpus.

![Benchmark page showing detector precision, recall, F1, and evaluation notes](docs/screenshots/07-benchmark.png)

### 9) Settings — check real capability state

**Settings** reports real browser/on-device/cloud/App Check capability. Unavailable local AI is shown honestly; local-only runs fail closed.

![Settings page showing capability status, model config, and privacy controls](docs/screenshots/09-settings.png)

---

## More UI views

| View | Screenshot |
|---|---|
| Privacy Firewall decision center | ![Privacy Firewall decision center](docs/screenshots/16-privacy-firewall.png) |
| Inspector Hybrid Lab | ![Inspector Hybrid Lab](docs/screenshots/17-inspector-lab.png) |
| Overview lifecycle | ![Overview lifecycle dashboard](docs/screenshots/18-overview-lifecycle.png) |
| Workspace document library | ![Workspace document library](docs/screenshots/13-workspace-documents.png) |
| Privacy before/after comparison | ![Privacy before and after comparison](docs/screenshots/15-privacy-before-after.png) |
| Landing (dark mode) | ![Landing page in dark mode](docs/screenshots/10-landing-dark.png) |
| Mobile workspace (390px) | ![Mobile workspace view](docs/screenshots/11-mobile-workspace.png) |

A local walkthrough video is at [`docs/screenshots/demo-walkthrough.webm`](docs/screenshots/demo-walkthrough.webm). The public ≤3-minute YouTube video with captions is a human submission step.

## Tech stack

- **Frontend:** React 19, TypeScript (strict), Vite, Tailwind 4, React Router
- **AI:** Firebase AI Logic (hybrid inference), App Check, Auth, Remote Config
- **Storage:** IndexedDB (Dexie/idb)
- **Backend (optional):** Express, PostgreSQL, Drizzle, Firebase Admin
- **Testing:** Vitest, Testing Library, Playwright

## License

Apache-2.0. See [LICENSE](LICENSE).