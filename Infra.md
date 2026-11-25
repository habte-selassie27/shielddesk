# Infra.md — ShieldDesk

> Infrastructure, deployment, CI, repo hygiene, demo video, and **submission runbook** for #BuildHybridAI 2026.
> Companion to `AGENTS.md`, `UI.md`, `Backend.md`.

**Today is Wed Nov 25, 2026. The deadline is Dec 1, 2026, 1:00am GMT+3 (the night of Mon Nov 30 in Addis Ababa). That is about 5 days and 12 hours of working time.** This file is organized around that clock.

---

## TABLE OF CONTENTS

1. Official requirements, mapped to tasks
2. Calendar and day-by-day plan (Nov 25 → Dec 1)
3. Environments and accounts
4. Repository setup (public, licensed, judge-friendly)
5. Firebase project setup (step by step)
6. App Check operations
7. Hosting, headers, CSP, caching
8. Local Gemini Nano setup and verification (Chrome)
9. Build tooling (Vite, TypeScript, Tailwind)
10. CI/CD (GitHub Actions) and preview channels
11. Quality gates and scripts
12. Observability, budget, and kill switches
13. Demo video production (YouTube, ≤ 3 min)
14. Devpost submission runbook and text drafts
15. Judge access, testing instructions, and tokens
16. Day-of runbook and contingency plans
17. Post-submission
18. Master checklist

---

# 1. OFFICIAL REQUIREMENTS, MAPPED TO TASKS

Source: the Devpost page for #BuildHybridAI 2026 (rules summary). **Re-read the Official Rules before submitting; they win over this file.**

| # | Requirement (from the page) | Where we satisfy it | Verify by |
|---|---|---|---|
| R1 | Gen AI app using **Firebase AI Logic**, with optional App Check, Remote Config, Firestore, Auth | `inference/` + Firebase init | README "Where Firebase AI Logic is called" table |
| R2 | Build for at least one platform: **Web (Chrome)** (Gemini Nano via Firebase AI Logic), Android, or iOS | Web app (Chrome) | Video shows Chrome |
| R3 | **App Check required**; debug tokens accepted in submissions | Part 6 | Enforcement on; hosted URL works on a clean profile |
| R4 | Text description: how Firebase AI Logic is used, features, value proposition | Part 14.3 draft | Devpost field filled |
| R5 | **Repo URL** (GitHub/GitLab) with all code, assets, instructions; **demonstrates Firebase AI Logic at runtime, imported and actually called** | Part 4, README table | Fresh clone runs; grep shows imports and calls |
| R6 | **Open-source license file**; repo **public**; license **detectable** in the repo About section (Apache preferred) | Apache-2.0 `LICENSE` | GitHub About shows "Apache-2.0" |
| R7 | **Demo video** showing the project functioning on its platform | Part 13 | Plays logged out |
| R8 | Video **≤ 3 minutes** (only the first 3 evaluated) | Script 2:30 | Duration check |
| R9 | Video **public on YouTube**, link on the submission form | Part 13 | Open in incognito |
| R10 | Video in **English** or with English subtitles | English narration + captions | Captions on |
| R11 | Hosted project URL strongly encouraged | Firebase Hosting | Part 7 |
| R12 | Free of charge to use; all materials in English | No paywall; English UI | — |
| R13 | Existing apps: summary of what was built during the period | **Not applicable if new**; if reusing code, document pre-existing parts | README "Built during the hackathon" |
| R14 | Select a platform on the submission form | Web/Chrome | Form |
| R15 | More than one submission allowed if substantially different | Single submission | — |

Judging criteria (page): **Technological Implementation**, **Design**, **Potential Impact**, **Quality of the Idea**.
Prizes: Grand $10k · 1st runner-up $7k · 2nd runner-up $4k · **Best Web/Chrome App $3k** · Best Android $3k · Best iOS $3k. Multi-platform apps get strong Grand Prize consideration; an outstanding single-platform app can still win.

**Strategy note:** with ~4,500 participants, the **Best Web/Chrome App** prize and a top-3 finish are the realistic targets. Optimize for: (a) unmistakable real hybrid inference, (b) a polished, coherent product, (c) a crisp, credible impact story, (d) a non-obvious idea (hybrid routing as the privacy mechanism).

---

# 2. CALENDAR AND DAY-BY-DAY PLAN

All times are **EAT (GMT+3)** unless stated. Deadline: **Dec 1, 01:00 EAT = Nov 30, 22:00 UTC = Nov 30, 14:00 PT**.

| Day | Date | Theme | Must finish by end of day |
|---|---|---|---|
| D0 | Wed Nov 25 (today) | **Foundation + spike** | Repo public with license; Firebase project; App Check debug token; **spike A–F proves all four hybrid modes**; hosted skeleton calls AI Logic with enforcement ON; **backup video v0** |
| D1 | Thu Nov 26 | **Privacy engine** | Detectors, merge, payload, approval with tests; IndexedDB storage; Demo-mode fixtures |
| D2 | Fri Nov 27 | **Workspace UI + gateway** | Editor, findings, payload, approval, cloud run end to end; Inspector v1. **Core loop works on the hosted URL (halfway mark).** |
| D3 | Sat Nov 28 | **Local AI + proof surfaces** | Local suggestions (verified), capability panel, Playground (four modes), Audit/Overview, Settings |
| D4 | Sun Nov 29 | **Eval + polish + freeze** | Benchmark corpus + results; a11y pass; bug bash. **Feature freeze at 20:00.** |
| D5 | Mon Nov 30 | **Ship** | Final video recorded by 14:00; README final; **submit by 18:00**; verify; polish after |
| — | Tue Dec 1 | Deadline 01:00 | Hands off after 22:00 Nov 30 |

Rules (from the tips, applied):

- **Start today.** Projects postponed are often never finished.
- **Submit early, polish after:** target **Mon Nov 30, 18:00 EAT** (7 hours before deadline). Devpost allows edits after submission, but verify this in the form.
- **Record a backup video on D0**, re-record on D5.
- **Halfway mark** (end of D2): core loop works end to end, or cut a feature, then cut another (`AGENTS.md` §2.4).
- Reserve **≥15%** of time for polish and explicit time for pitch rehearsal (solo cost).
- Record the final video at a sane hour (Mon ~10:00–14:00), not at 4 a.m.
- Keep **every deadline you're chasing in one list** (other hackathons too). Add this one: **Dec 1 01:00 EAT**.

## 2.1 Time budget (hours, assuming ~10 productive hours/day)

| Block | Hours |
|---|---|
| D0 setup + spike + skeleton deploy + backup video | 6 |
| Privacy engine + tests | 10 |
| Workspace UI + gateway + Inspector | 12 |
| Local AI + Playground + Audit/Overview/Settings | 10 |
| Benchmark + a11y + polish | 8 |
| README + screenshots + video + submission | 8 |
| Buffer | 6 |

If you fall behind, cut in this order: Tier B backend → Overview dashboard → auth beyond anonymous → Playground "Run all four" → Benchmark live charts (keep a static table) → re-identification.

## 2.2 Google Account Quota (optional)

The rules describe optional quota requests for **advanced features** (e.g., image generation). Sprint 3 (final) closes **Wed Nov 25, 10:00 AM PT (= 21:00 EAT today)**, with accounts valid for 4 days. **ShieldDesk is text-only, so skip it.** Don't let this distract from D0 work.

---

# 3. ENVIRONMENTS AND ACCOUNTS

| Environment | Purpose | URL | Config source |
|---|---|---|---|
| `local` | Development | `http://localhost:3000` | `.env.local` + App Check **debug token** |
| `emulator` | Rules/e2e tests | `http://localhost:5000` | `VITE_USE_EMULATORS=true` |
| `preview` | PR/branch previews | Firebase Hosting preview channel | CI secrets |
| `production` | Judges | `https://<project>.web.app` | Hosting + Remote Config |

Accounts to have ready **today**:

- [ ] GitHub account with 2FA, repo `shielddesk` (public).
- [ ] Google account for Firebase/Google Cloud (billing: check whether Blaze is needed; text inference is free within usage limits per the page, but confirm in the console).
- [ ] YouTube channel (upload permission verified; some accounts need phone verification for >15 min or custom thumbnails: do this **now**, not on submission day).
- [ ] Devpost account joined to the hackathon, Discord joined (`#hackathon-help`).
- [ ] A screen recorder (OBS) tested with your microphone.

Secrets handling:

- Never commit `.env*`. Keep a private note (password manager) listing: Firebase config, reCAPTCHA keys, debug tokens (by name), CI secrets.
- Rotate anything accidentally exposed immediately.

---

# 4. REPOSITORY SETUP (PUBLIC, LICENSED, JUDGE-FRIENDLY)

## 4.1 Create the repo (today)

```bash
mkdir shielddesk && cd shielddesk
git init -b main
# Add AGENTS.md, UI.md, Backend.md, Infra.md at the root
# Add Apache-2.0 LICENSE (copy the standard text; fill year and your name)
git add . && git commit -m "chore: initial repo with specs and license [E0-01]"
gh repo create shielddesk --public --source=. --remote=origin --push
```

## 4.2 License detectability (explicit requirement)

- Put the **standard Apache-2.0 text** in a file named exactly `LICENSE` (GitHub detects this and shows "Apache-2.0" in the About sidebar).
- After pushing, open the repo page and **confirm the license badge appears in About**. If it doesn't, the file content/format is wrong; fix it.
- Set repo **About**: description "Privacy-first hybrid AI document workspace built with Firebase AI Logic", website = hosted URL, topics: `firebase`, `firebase-ai-logic`, `hybrid-inference`, `gemini-nano`, `privacy`, `on-device-ai`, `react`, `typescript`, `buildhybridai`.

## 4.3 Branching and history (judges read history)

- `main` always deployable. Short-lived branches `feat/<task-id>-slug`.
- Small commits with task ids (convention in `AGENTS.md` §18.4). **No giant single commit.**
- Push at least every block so history shows steady progress over the competition window.
- If any code pre-dates the competition, say so in README ("Built during the hackathon" section) and keep new work visible in commits after Nov 25.

## 4.4 What the repo must contain (checklist)

- [ ] `README.md` (judge-first: How to test at top).
- [ ] `LICENSE` (Apache-2.0, detectable).
- [ ] `.env.example` (no secrets) and clear setup steps.
- [ ] All source, assets, fixtures, and sample documents (synthetic).
- [ ] `docs/` with architecture diagram, screenshots, `firebase-api-notes.md`, `contract-test-log.md`, `demo-environment.md`.
- [ ] `firebase.json`, `firestore.rules`, `firestore.indexes.json`, `remoteconfig.template.json`.
- [ ] CI workflow in `.github/workflows/`.
- [ ] `npm run` scripts documented.

## 4.5 Proving "Firebase AI Logic at runtime" (explicit requirement)

The rules require that the repo **demonstrate use of Firebase AI Logic at runtime, imported and actually called**. Make it effortless to verify:

README section (exact table):

```md
## Where Firebase AI Logic is called
| What | File | Function | SDK calls |
|---|---|---|---|
| App + App Check + AI init | `frontend/src/inference/firebase.ts` | `getFirebaseApp`, `getAIService` | `initializeApp`, `initializeAppCheck`, `getAI` |
| Hybrid model construction | `frontend/src/inference/modes.ts` | `buildModel` | `getGenerativeModel` with hybrid mode |
| Local-only suggestions | `frontend/src/inference/local.ts` | `localSuggest` | `generateContent` (only_on_device) |
| Approved cloud analysis | `frontend/src/inference/gateway.ts` | `runCloudAnalysis` | `generateContent` (only_in_cloud) |
| Hybrid Playground (4 modes) | `frontend/src/inference/playground.ts` | `runPlayground` | `generateContent` (all modes) |
```

Add a one-line verify command: `grep -rn "firebase/ai" frontend/src/inference`.

---

# 5. FIREBASE PROJECT SETUP (STEP BY STEP)

## 5.1 Console steps

1. Create project `shielddesk-<suffix>` (disable Google Analytics: less data, fewer questions).
2. **Add Web app**; copy config values into `.env.local`.
3. **Build → AI Logic**: enable with the **Gemini Developer API** provider.
4. **App Check**: register the web app with reCAPTCHA (Enterprise or v3); note the **site key** for `.env.local`.
5. **App Check → Apps → Manage debug tokens**: create a token for local dev (name: `dev-<yourname>`).
6. **App Check → APIs**: set **Firebase AI Logic** to **Enforced** (the page says enforcement is required). If enforcement toggles don't appear, follow the current docs.
7. **Authentication → Sign-in method**: enable **Anonymous**.
8. **Firestore Database**: create in production mode (rules will be deployed from the repo).
9. **Remote Config**: create parameters from `remoteconfig.template.json` and **Publish**.
10. **Hosting**: initialize and note the default domain.
11. In Google Cloud console: **API key restrictions** (HTTP referrers = localhost + hosted domain), set a **budget alert**.

## 5.2 CLI steps

```bash
npm i -g firebase-tools
firebase login
firebase use --add            # select the project, alias: default
firebase init hosting firestore emulators remoteconfig
# hosting: public dir = frontend/dist; SPA rewrite = yes; do NOT overwrite index.html
```

## 5.3 `firebase.json`

```jsonc
{
  "hosting": {
    "public": "frontend/dist",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
    "rewrites": [{ "source": "**", "destination": "/index.html" }],
    "headers": [
      {
        "source": "**",
        "headers": [
          { "key": "X-Content-Type-Options", "value": "nosniff" },
          { "key": "Referrer-Policy", "value": "no-referrer" },
          { "key": "X-Frame-Options", "value": "DENY" },
          { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=(), payment=()" },
          { "key": "Cross-Origin-Opener-Policy", "value": "same-origin" }
        ]
      },
      {
        "source": "**/*.@(js|css|woff2|svg|png|jpg|webp)",
        "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
      },
      {
        "source": "/index.html",
        "headers": [{ "key": "Cache-Control", "value": "no-cache" }]
      }
    ]
  },
  "firestore": { "rules": "firestore.rules", "indexes": "firestore.indexes.json" },
  "remoteconfig": { "template": "remoteconfig.template.json" },
  "emulators": {
    "auth": { "port": 9099 },
    "firestore": { "port": 8080 },
    "hosting": { "port": 5000 },
    "ui": { "enabled": true, "port": 4000 }
  }
}
```

CSP is added in §7 (Report-Only first).

## 5.4 Deploy commands

```bash
npm run build
firebase deploy --only firestore:rules,firestore:indexes
firebase deploy --only remoteconfig
firebase deploy --only hosting
# Preview channel for risky changes:
firebase hosting:channel:deploy preview-$(git rev-parse --short HEAD) --expires 3d
```

## 5.5 Day-0 acceptance (before any feature work)

- [ ] `https://<project>.web.app` loads.
- [ ] A hidden `/__spike` route (dev only, removed before submission) calls AI Logic in **only_in_cloud** and shows the response + **observed source**, **with enforcement on**.
- [ ] Same page calls **only_on_device** and shows either a response or the exact unavailable error.
- [ ] Results recorded in `docs/firebase-api-notes.md` (SDK version, symbol names).
- [ ] Debug token registered; `.env.local` works locally.

---

# 6. APP CHECK OPERATIONS

(Design in `Backend.md` §4. This section is the operational runbook.)

## 6.1 Setup order

1. Create reCAPTCHA key for the hosted domain (+ `localhost` for dev if allowed by the provider).
2. Register the key in Firebase App Check.
3. Add `VITE_APPCHECK_SITE_KEY` to CI/hosting build env.
4. Create **three** debug tokens: `dev-local`, `ci-e2e` (if used), `judge-2026-12` (see Part 15).
5. Turn on enforcement for **AI Logic** only after local and hosted tests pass, then re-test.

## 6.2 Debug token hygiene

- Debug tokens are **secrets**. Store in a password manager.
- Local dev: set via `.env.local`; never in committed files.
- For judges: see Part 15 (dedicated token, private channel, revoke after judging).
- Make sure the **production bundle does not include the debug token** (`import.meta.env.DEV` gate; check with `grep -r "APPCHECK_DEBUG" frontend/dist` → should be empty).

## 6.3 Smoke tests (run after every deploy)

```
1. Open hosted URL in a clean Chrome profile → scan sample → approve → run cloud → success.
2. Settings → App Check shows "token ok".
3. In DevTools, block firebaseappcheck.googleapis.com → cloud run must FAIL CLOSED with app_check_failed (then unblock).
```

---

# 7. HOSTING, HEADERS, CSP, CACHING

## 7.1 CSP rollout (Report-Only first)

A strict CSP can silently break Firebase/reCAPTCHA. Roll out safely:

1. Add the header as **`Content-Security-Policy-Report-Only`** and watch the console for violations during a full happy-path run.
2. Fix/extend allowed sources.
3. Switch to enforcing `Content-Security-Policy` only after a clean run. **Do this before D5; never on submission day.**

Starting point (adjust to violations you observe; **verify domains**):

```
default-src 'self';
script-src 'self' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/;
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
font-src 'self' data:;
connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://www.google.com;
frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/;
worker-src 'self' blob:;
object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';
```

Notes: `style-src 'unsafe-inline'` is often needed for CSS-in-JS/Tailwind runtime; try without first. Self-host fonts (no `fonts.googleapis.com`). The on-device model runs in the browser and needs no extra `connect-src`, but **model download** may use browser-internal channels, not page requests.

## 7.2 Performance budget

| Metric | Target |
|---|---|
| Landing LCP | < 1.5 s on laptop broadband |
| Initial JS (gzip) | ≤ 300 KB; Firebase imported modularly only where needed |
| Route code splitting | Playground, Benchmark, Audit lazy-loaded |
| Fonts | `font-display: swap`, subset Latin |
| Images | SVG only (no raster except screenshots in docs) |

Analyze with `vite-bundle-visualizer` once on D4.

## 7.3 SPA behavior

- Hosting rewrite to `/index.html` for client routes.
- Handle deep links (`/app/workspace/:id`) when the document doesn't exist locally → friendly "Document not found on this device" screen (documents are local-only).

## 7.4 Custom domain (optional)

Skip unless trivial. `*.web.app` is fine. If you add one, update: App Check reCAPTCHA domains, Firebase authorized domains, API key referrers, README/Devpost links.

---

# 8. LOCAL GEMINI NANO SETUP AND VERIFICATION (CHROME)

The on-device path is the heart of the privacy story. **Verify it on your demo machine on D0.** Exact flags and UI change between Chrome versions, so treat the steps below as a checklist to confirm against the current Chrome and Firebase docs (`VERIFY`).

## 8.1 Environment prerequisites (VERIFY against current docs)

- Desktop Chrome, recent stable/Beta/Canary as required by the docs for the built-in AI APIs.
- Sufficient disk space and a supported GPU/CPU configuration for the on-device model.
- Unmetered connection for the first model download.

## 8.2 Verification steps

1. Update Chrome; note the exact version (`chrome://version`).
2. Follow the Firebase AI Logic hybrid/web guide for enabling on-device inference (flags/settings if required). Record each setting changed in `docs/demo-environment.md`.
3. Check model availability via the SDK probe (and Chrome's own internals page for on-device model status, if available in your version: `VERIFY` the exact URL).
4. Trigger the download (via the SDK helper or browser UI) and wait until the state reads **available**.
5. Run the spike `only_on_device` call. Confirm `observed = ON_DEVICE`.
6. **Network proof:** open DevTools → Network, run a local-only task, confirm **no requests** to AI endpoints. Capture a screenshot for docs.
7. Run `prefer_on_device`; confirm it uses the device. Then simulate unavailability (see §8.3) and confirm it **falls back to cloud and is reported as `IN_CLOUD`**.

## 8.3 Simulating "no local model" (for the fallback demo)

Options (pick what works on your Chrome version):

- Use a **second Chrome profile** where the model has not been downloaded/enabled.
- Disable the on-device setting temporarily (`VERIFY` method).
- Use `?forceNoLocal=1` **dev-only** query param that makes `detectCapability` report `unavailable` (the router then blocks `only_on_device`; for `prefer_*`, the SDK itself decides, so prefer the profile approach for real fallback proof).

Never fake the SDK's observed source. The dev flag only affects capability reporting and is **removed/ignored in production builds**.

## 8.4 Demo machine lock-in

- Decide on **one machine + one Chrome profile** for the video and live demo.
- Freeze Chrome auto-updates on D4–D5 if possible (an update could invalidate the model state).
- Keep the exact Chrome version in `docs/demo-environment.md` and in the README ("Verified on Chrome <version>, <OS>").
- Download the model **before** recording; keep the profile intact.

## 8.4b If on-device inference cannot be made to work

Plan B (honest): the product still demonstrates hybrid behavior via `prefer_on_device` **falling back to cloud**, with the Inspector showing the observed `IN_CLOUD` and Settings showing the real reason local is unavailable. The privacy story shifts to rules-only local scan + approval gate. Disclose this in the README and video. **Do not simulate on-device.** (Ask on Discord `#hackathon-help` early if setup blocks you.)

---

# 9. BUILD TOOLING

## 9.1 Versions and tooling

- Node LTS (pin in `.nvmrc` and `package.json engines`).
- Vite 8, React 19, TypeScript strict, Tailwind CSS 4, React Router.
- Package manager: `npm` (lockfile committed). Pin exact versions for Firebase and critical deps.
- `"type": "module"`.

## 9.2 `vite.config.ts` (frontend)

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: 'frontend',
  plugins: [react(), tailwind()],
  resolve: { alias: { '@': fileURLToPath(new URL('./frontend/src', import.meta.url)) } },
  build: {
    target: 'es2022',
    sourcemap: false,                // keep bundle small and avoid leaking comments
    chunkSizeWarningLimit: 400,
    rollupOptions: {
      output: {
        manualChunks: { firebase: ['firebase/app', 'firebase/app-check', 'firebase/ai', 'firebase/auth', 'firebase/firestore', 'firebase/remote-config'] },
      },
    },
  },
  server: { port: 3000, strictPort: true },
});
```

## 9.3 TypeScript config highlights

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "exactOptionalPropertyTypes": true,
    "noFallthroughCasesInSwitch": true,
    "moduleResolution": "bundler",
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "paths": { "@/*": ["./frontend/src/*"] }
  }
}
```

Protected dirs (`privacy/`, `inference/`, `storage/`) additionally enforce `no-explicit-any` via ESLint override.

## 9.4 Dependency policy

Allowed (small, justified): `react`, `react-dom`, `react-router`, `firebase`, `zod`, `idb` (or hand-rolled), `lucide-react`, `marked`, `dompurify`, `@fontsource-variable/inter`, `@fontsource/jetbrains-mono`. Dev: `vitest`, `@testing-library/*`, `fake-indexeddb`, `@playwright/test`, `axe-core`/`@axe-core/playwright`, `eslint`, `typescript`, `tsx`, `@firebase/rules-unit-testing`.

No analytics SDKs. No UI kits. Run `npm audit --omit=dev` weekly (CI step).

---

# 10. CI/CD (GITHUB ACTIONS) AND PREVIEW CHANNELS

Keep CI small and fast. A red build near the deadline is worse than no CI. **Do not spend more than 45 minutes on CI.**

## 10.1 `ci.yml`

```yaml
name: ci
on:
  push: { branches: [main] }
  pull_request:
concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }

jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm run test
      - run: npm run check:secrets
      - run: npm audit --omit=dev --audit-level=high
        continue-on-error: true      # report, don't block the deadline
      - run: npm run build
        env:
          VITE_FIREBASE_API_KEY: ${{ secrets.VITE_FIREBASE_API_KEY }}
          VITE_FIREBASE_AUTH_DOMAIN: ${{ secrets.VITE_FIREBASE_AUTH_DOMAIN }}
          VITE_FIREBASE_PROJECT_ID: ${{ secrets.VITE_FIREBASE_PROJECT_ID }}
          VITE_FIREBASE_APP_ID: ${{ secrets.VITE_FIREBASE_APP_ID }}
          VITE_APPCHECK_SITE_KEY: ${{ secrets.VITE_APPCHECK_SITE_KEY }}
      - name: Ensure no debug token in bundle
        run: "! grep -R \"APPCHECK_DEBUG\" frontend/dist"
```

## 10.2 Preview deploys (optional)

```yaml
  preview:
    if: github.event_name == 'pull_request'
    needs: verify
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci && npm run build
      - uses: FirebaseExtended/action-hosting-deploy@v0
        with:
          repoToken: ${{ secrets.GITHUB_TOKEN }}
          firebaseServiceAccount: ${{ secrets.FIREBASE_SERVICE_ACCOUNT }}
          projectId: ${{ secrets.VITE_FIREBASE_PROJECT_ID }}
          channelId: pr-${{ github.event.number }}
          expires: 3d
```

If service-account setup is slow, **deploy manually** with the CLI. Manual deploy is acceptable for the hackathon.

## 10.3 Release process (manual, reliable)

```
1. git checkout main && git pull
2. npm ci && npm run lint && npm run typecheck && npm run test && npm run build
3. firebase deploy --only hosting
4. Smoke test on the hosted URL (Part 6.3 + checklist 18.2)
5. git tag v0.x && git push --tags
```

Tag the **submission commit** (`submission-2026-11-30`) so judges can see exactly what was submitted.

---

# 11. QUALITY GATES AND SCRIPTS

## 11.1 Script catalog

| Script | Purpose |
|---|---|
| `npm run dev` | Frontend dev server (:3000) |
| `npm run emu` | Firebase emulators |
| `npm run lint` | ESLint with restricted imports and custom rules |
| `npm run typecheck` | `tsc --noEmit` for frontend (and backend if present) |
| `npm run test` | Vitest unit/integration |
| `npm run e2e` | Playwright scenarios |
| `npm run corpus` / `npm run bench` | Synthetic corpus and detector benchmark |
| `npm run check:secrets` | Fails if keys/tokens appear in tracked files |
| `npm run check:logs` | Fails if `console.*` appears outside allowed files |
| `npm run smoke` | Post-deploy checks on the hosted URL |
| `npm run build` / `npm run preview` | Production build / local preview |

## 11.2 `check-no-secrets.ts` outline

- Walk `git ls-files`; for each text file, scan with patterns: `AIZA[0-9A-Za-z_-]{35}`, `sk-[A-Za-z0-9_-]{20,}`, `ghp-X-[A-Za-z0-9]{36}`, `-----BEGINX [A-Z ]*PRIVATE KEY-----`, `FIREBASE_APPCHECK_DEBUG_TOKEN\s*=\s*['"][0-9a-f-]{20,}`.
- Allow-list: `tests/fixtures/**` fake keys marked with `# synthetic` and `.env.example` empty values.
- Exit non-zero on any hit; print file and line (never the full secret).

Also run once locally against **git history**: `git log -p | grep -E "AIZA|APPCHECK_DEBUG"`. If anything leaked: rotate keys, then consider rewriting history **before** the repo becomes public (do this today, since the repo is created today).

## 11.3 `smoke.ts` outline

1. `GET <hosted>/` → 200, contains app root.
2. `GET <hosted>/app/workspace` → SPA served.
3. (Manual, `@live`) run cloud analysis on a sample.
4. Print a table; exit non-zero on failure.

## 11.4 Pre-commit hooks (optional, 10 minutes)

`husky` + `lint-staged`: ESLint on staged files; `check:secrets` on staged files. Skip if it slows you down.

---

# 12. OBSERVABILITY, BUDGET, AND KILL SWITCHES

## 12.1 What to watch (judging window: now → ~Dec 8)

| Signal | Where | Action |
|---|---|---|
| Spend/usage | Google Cloud Billing + Firebase usage dashboards | Budget alert emails; set low thresholds |
| AI Logic errors/quota | Firebase console / Cloud monitoring | Tune client cooldown; use `kill_cloud_runs` if needed |
| Hosting errors | Hosting dashboard | Redeploy known-good tag |
| Remote Config changes | Console | Keep a changelog in `docs/ops-log.md` |

## 12.2 Kill switches (tested)

- **`kill_cloud_runs=true`** (Remote Config): disables cloud analysis with message "Cloud analysis is temporarily paused." Test it on D4 and note the **propagation time** (minimum fetch interval!). For the judging window set `minimumFetchIntervalMillis` to **≤ 15 minutes** so the switch is effective quickly.
- **`enable_playground=false`**: hides the Playground if it misbehaves.
- **Rollback**: `firebase hosting:clone` or redeploy tag `submission-2026-11-30`.

## 12.3 Cost control

- Text inference is free within usage limits (per the page). Verify the project is on a plan where overages are impossible or tightly bounded; **set a budget alert at a very low amount**.
- Client-side cooldown and per-hour cap (`Backend.md` §11.3).
- API key restricted to your domains.
- No unbounded loops: the Playground "Run all four" is user-triggered only.

## 12.4 Ops log

Keep `docs/ops-log.md` (public-safe): dated entries of deploys, config changes, incidents. It doubles as evidence of ongoing shipping, which sponsors like.

---

# 13. DEMO VIDEO PRODUCTION (YOUTUBE, ≤ 3 MIN)

**Rules recap (from the page):** shows the project functioning on its platform; **≤ 3 minutes** (only the first 3 minutes may be evaluated); **public on YouTube**, link on the submission form; **English or English subtitles**.

## 13.1 Plan

| Version | When | Purpose |
|---|---|---|
| v0 backup | Wed Nov 25 (D0) | Rough screen capture of the spike + skeleton. Insurance. |
| v1 draft | Sat Nov 28 (D3) | Full script run-through; find UI rough edges |
| **final** | **Mon Nov 30, 10:00–14:00 EAT** | The submission video; recorded at a sane hour |

## 13.2 Script (target 2:40, hard cap 3:00)

Use the timed script in `AGENTS.md` §16.1 and adapt to the final UI. Structure:

| Time | Beat | Show |
|---|---|---|
| 0:00–0:08 | **Problem in one sentence + product visible** | Workspace with the sample open |
| 0:08–0:30 | **Local scan** | Rules + local AI suggestions; Local AI pill = available; Data strip |
| 0:30–0:50 | **Review + lock** | Toggle a finding; API key lock dialog |
| 0:50–1:10 | **Payload + approval** | Exact payload, hash, countdown |
| 1:10–1:35 | **Cloud analysis** | Result with placeholders; observed `IN_CLOUD` badge |
| 1:35–2:00 | **Inspector** | Mixed `ON_DEVICE` / `IN_CLOUD` rows; "Why this source?" |
| 2:00–2:20 | **Fail closed** | Edit one character → approval dies → blocked counter |
| 2:20–2:35 | **Hybrid proof** | Playground: four modes, one falling back (or show the fallback honestly) |
| 2:35–2:45 | **Close** | Benchmark glance + one-line belief |

Narration principles:

- **First 15 seconds show the working product** (not logo, not slides, not your face).
- Open with the problem in one sentence: "Maya can't paste a client contract into a cloud AI, so she doesn't get AI at all."
- Name the sponsor tech clearly, once: "ShieldDesk uses Firebase AI Logic hybrid inference: the on-device model for raw text, the cloud only for what the user approves."
- Say the three memorable lines: **cloud only sees what I approved · it shows where inference really happened · it fails closed.**
- ~60% explaining / 40% demoing is common Devpost guidance, but this rubric rewards seeing the product; aim for **50/50** with the demo carrying the explanation.

## 13.3 Recording setup

- OBS, 1920×1080, 30 fps, MP4/H.264 (works well for YouTube). Mic: quiet room, pop filter or distance; record narration **separately** if easier and align.
- Browser: clean Chrome profile (the **verified** one with the local model), zoom 110–125%, bookmarks bar hidden, notifications off, DND on.
- Clear IndexedDB, reload, then load the sample so the first frame is clean.
- Hide any DevTools token views. **Never show debug tokens or API keys on screen.**
- Cursor highlight (optional) for clarity.
- Rehearse **twice** with a timer. Record in sections (3–4 takes) and edit.

## 13.4 Editing and captions

- Light editing: cuts, zooms on key UI, text callouts ("On this device", "Observed: IN_CLOUD").
- **Captions/subtitles:** upload an English `.srt` (auto-captions + manual fix). Required if narration isn't clearly English.
- Keep music off or very low; clarity first.
- Add a final 2-second title card with **ShieldDesk** and the repo/hosted URL (counts within the 3 minutes).

## 13.5 YouTube upload checklist

- [ ] Title: "ShieldDesk — Privacy-first hybrid AI (Firebase AI Logic) | #BuildHybridAI 2026".
- [ ] Description: 2-sentence summary + hosted URL + repo URL + "Built with Firebase AI Logic hybrid inference".
- [ ] Visibility: **Public** (not Unlisted) — rules say "publicly visible on YouTube". Confirm in incognito.
- [ ] Audience: "Not made for kids".
- [ ] Captions uploaded and enabled.
- [ ] Duration **< 3:00** (confirm in Studio; aim 2:45).
- [ ] Thumbnail: simple (product screenshot + title).
- [ ] Copy the **watch URL** (not the Studio URL).
- [ ] Wait for HD processing to finish before submitting.

## 13.6 Backup

Keep the raw footage and edited MP4 locally and in cloud storage. If YouTube processing stalls near the deadline, you still have the file.

---

# 14. DEVPOST SUBMISSION RUNBOOK AND TEXT DRAFTS

## 14.1 Walkthrough (do a dry run on D4)

1. Open the hackathon page → **My projects** → **Create project** (you may need to be registered).
2. Fill **Project name**, **tagline**, **short description**.
3. Select the **platform: Web (Chrome)** (the rules say platform selection is required; the Sponsor can reassign).
4. Paste the detailed description (draft below).
5. Add **"Built with"** tags.
6. Add links: **hosted URL**, **GitHub repo**, **YouTube video**.
7. Upload screenshots (from `docs/screenshots/`).
8. Fill **testing instructions** (see Part 15).
9. Answer "what's still broken/limitations" honestly if the form asks.
10. **Submit.** Then re-open the public project page in incognito and verify every link and the video embed.
11. Save/refresh a **confirmation** (screenshot + email).

Keep a list of all other hackathon deadlines next to this one.

## 14.2 Names and short copy

- **Name:** ShieldDesk
- **Tagline:** Confidential documents, analyzed without handing them over.
- **Short description (≤ 200 chars):** ShieldDesk scans confidential text on your device, lets you approve a sanitized payload, and uses Firebase AI Logic hybrid inference to analyze it, showing where inference really ran.

## 14.3 Detailed description (draft; edit with real numbers)

```md
## Inspiration
Professionals like paralegals and clinic admins handle documents full of names, IBANs, and secrets. Cloud AI could save them hours, but pasting a client contract into a chatbot isn't an option. On-device AI is private but not available on every machine. Hybrid inference can do both, if the privacy boundary is enforced rather than assumed.

## What it does
ShieldDesk is a privacy-first AI document workspace.
1. You paste or import a document. Raw text stays on your device (IndexedDB).
2. A local scan finds sensitive items using deterministic detectors (emails, IBANs with checksum, cards with Luhn, API keys, and more) plus suggestions from the on-device model.
3. You review redactions. Secrets are locked by default.
4. ShieldDesk builds a sanitized payload and shows exactly what the cloud would receive.
5. You approve it. The approval is bound to the payload hash and document revision, expires, and works once.
6. The approved payload is analyzed in the cloud. The Inspector shows the *observed* inference source, latency, and status for every run.
7. Original values can be mapped back **only on your device**.
If anything changes after approval, the send is blocked and counted. If the inference source can't be verified, the output is discarded.

## How we use Firebase AI Logic
- **Hybrid inference SDK** with explicit modes: `only_on_device` for raw-text tasks (local suggestions), `only_in_cloud` for approved sanitized analysis, and `prefer_on_device` / `prefer_in_cloud` in a Playground that demonstrates real fallback behavior.
- We read the **observed inference source** from the SDK response and refuse to trust the requested mode.
- **App Check** is initialized before any AI call; cloud features fail closed if attestation fails.
- **Remote Config** holds the cloud model id, limits, and a kill switch so the deployed app survives model churn.
- **Authentication (anonymous)** and **Firestore** store metadata only (never document text) with append-only security rules.
Where to look in the repo: see the "Where Firebase AI Logic is called" table in the README.

## How we built it
React 19 + TypeScript (strict) + Vite + Tailwind. A pure `privacy/` layer (detectors, merge, payload, approval), an `inference/` layer that is the only code allowed to import Firebase AI Logic, IndexedDB storage, and Playwright/Vitest tests including a no-network assertion for local-only runs.

## Challenges
Making "on-device" a verifiable claim rather than a label; designing approvals that can't be replayed or mutated; keeping the model out of the verdict (rules decide, the model only suggests, the human approves).

## Accomplishments
Measured detector precision/recall on a labeled synthetic corpus, a leak-rate metric for sanitized payloads, and a Benchmark page that publishes failure cases honestly.

## What we learned
Hybrid inference is most powerful when routing policy is tied to data sensitivity: local for raw, cloud only for approved.

## What's next
Chunking for long documents, PDF/DOCX parsing in a worker, team policy packs, and Android/iOS clients on the same hybrid SDK.

## Limitations (honest)
Not a compliance certification. Detectors have false negatives (see Benchmark). On-device availability depends on browser, OS, and hardware.
```

Rules for the final copy:

- Every claim must be true on the submission commit. Replace placeholders with **real measured numbers** from `benchmark-results.json`.
- Include the phrase **Firebase AI Logic** and the four modes by name.
- Keep it scannable (judges skim).

## 14.4 "Built with" tags

`firebase-ai-logic`, `firebase-app-check`, `firebase-remote-config`, `firebase-authentication`, `cloud-firestore`, `gemini-nano`, `gemini`, `react`, `typescript`, `vite`, `tailwindcss`, `indexeddb`, `vitest`, `playwright`.

## 14.5 Screenshots (order)

Landing → Workspace findings → Payload + approval → Result with `IN_CLOUD` badge → Inspector → Playground → Benchmark → Settings capability (see `UI.md` §16.3).

---

# 15. JUDGE ACCESS, TESTING INSTRUCTIONS, AND TOKENS

## 15.1 Principle

A judge who can't run it can't score it. Make the **hosted URL work with zero setup** and give a **clear fallback** for judges who prefer to run locally.

## 15.2 Testing instructions (paste into the form and README top)

```md
### How to test (60 seconds)
1. Open <HOSTED URL> in desktop Chrome. No sign-up needed (anonymous session).
2. Click "Try with a sample", then "Scan locally".
3. Review findings, open the Payload tab, click "Approve", then "Run cloud analysis".
4. Open "Inspector" to see the requested vs OBSERVED inference source.
5. Edit one character after approving to watch the send be blocked (fail closed).
6. Optional: open "Playground" to see the four hybrid modes on non-confidential text.

Local AI: ShieldDesk uses the on-device model when your Chrome supports it (see Settings → Capability). If it isn't available, scanning falls back to rules-only and local-only runs are blocked rather than sent to the cloud.
Verified on Chrome <version> / <OS>.

Run locally: `git clone <repo> && cd shielddesk && npm ci && cp .env.example .env.local && npm run dev`
(You need your own Firebase project and an App Check debug token; steps in README → Running locally.)
```

## 15.3 Debug token for judges

The rules state debug tokens are accepted in submissions. Recommended handling:

1. Create **`judge-2026-12`** in App Check → Manage debug tokens.
2. Put it **only** in the Devpost **private testing instructions / credentials field** if one exists (or the non-public field the form provides). **Never** in the public README, repo, video, or screenshots.
3. Explain usage in one sentence: "Set `VITE_APPCHECK_DEBUG_TOKEN` in `.env.local` for local runs."
4. Set a reminder to **revoke** it after judging (~Dec 8; check the schedule on the Devpost page).
5. The **hosted URL must not require** this token.

If the form has no private field, rely on the hosted URL (production App Check provider) and a README alternative: "Create your own debug token in your Firebase project."

## 15.4 Judge-proofing the hosted app

- [ ] Works in a **clean Chrome profile** (no extensions, no flags).
- [ ] Works **without** local AI (rules-only + cloud + Inspector, with honest messaging).
- [ ] Works **offline for local features** after first load (optional PWA; skip if short on time).
- [ ] No sign-in wall; no cookie banners required.
- [ ] Demo Mode available and clearly labeled for the sample docs, but the **real path is the default**.
- [ ] Rate limits friendly: if a judge clicks "Run all four" twice quickly, the app queues/cools down rather than erroring.
- [ ] `kill_cloud_runs=false` during the judging window.

---

# 16. DAY-OF RUNBOOK AND CONTINGENCY PLANS

## 16.1 Mon Nov 30 schedule (EAT)

| Time | Action |
|---|---|
| 08:00 | Final bug bash on the hosted URL (clean profile). Fix only blockers. |
| 09:30 | README final pass; verify table "Where Firebase AI Logic is called". |
| 10:00–13:00 | **Record final video** (sections), edit, add captions. |
| 13:00 | Upload to YouTube; wait for HD processing. |
| 14:30 | Tag `submission-2026-11-30`; final deploy; smoke tests. |
| 15:30 | Fill Devpost (dry-run done earlier). Paste description, links, testing instructions. |
| **18:00** | **Submit.** Verify page in incognito (links, embed). |
| 18:00–21:00 | Optional polish edits (copy, screenshots). **No risky deploys.** |
| 22:00 | Hands off. Deadline at 01:00 EAT. |

## 16.2 Contingency table

| Failure | Detection | Response |
|---|---|---|
| Hosted AI calls fail (App Check) | Smoke test | Check domain registration/keys; fall back to preview channel; keep debug token path ready |
| Quota/429 spike | Errors in Inspector | Increase cooldown; `kill_cloud_runs` only if necessary (it disables the core demo; prefer cooldown) |
| Local model unavailable on demo machine | Settings pill | Use the second profile/machine; otherwise Plan B (Part 8.4b) with honest messaging |
| YouTube processing delayed | Studio | Submit with the link anyway (public, processing) and re-check; keep MP4 backup |
| Chrome auto-updated and broke model | Capability check | Re-download model; verify; record on stable state |
| Devpost form issue | Form errors | Screenshot; contact the hackathon manager via the page email; submit what you can before the deadline |
| Repo license not detected | GitHub About | Fix `LICENSE` file format; push; refresh |
| Last-minute bug | Smoke test | Revert to the last known good tag; do not push risky fixes after 18:00 |
| Internet outage | — | Tether phone; pre-record sections earlier; submit from a reliable location |

## 16.3 "Stop and think" rules for the last 6 hours

1. No new features. Bugs, copy, video, README only.
2. Every change must have a reason a judge would notice.
3. After each deploy: run the 60-second test from Part 15.2.
4. If tired, stop. Mistakes at 3 a.m. cost more than polish gains.

---

# 17. POST-SUBMISSION

- [ ] Re-open the submission in incognito; confirm status "Submitted".
- [ ] Keep the hosted app running and the budget alert on through the judging period.
- [ ] Continue small improvements on `main` only if they cannot break the hosted version (use preview channels). **The submitted commit is tagged.**
- [ ] Post on X with the demo GIF + repo (judges and the Firebase team notice shipping after the deadline).
- [ ] Add a short **Updates** post on Devpost: what you measured, what you learned.
- [ ] Revoke the judge debug token after the judging window.
- [ ] Turn lessons into regression tests and reusable modules (every loss is a codebase).
- [ ] If you reached out for quota or help on Discord, close the loop with a thank-you note.

---

# 18. MASTER CHECKLIST

## 18.1 By end of D0 (today)

- [ ] Public repo with **Apache-2.0 `LICENSE`** detected in About.
- [ ] Firebase project: AI Logic, App Check (debug token), Auth (anon), Remote Config, Hosting.
- [ ] Spike proves four modes + observed source; notes in `docs/firebase-api-notes.md`.
- [ ] Hosted skeleton calls AI Logic with **enforcement ON**.
- [ ] Local Gemini Nano verified on the demo machine (or Plan B decided).
- [ ] Backup video v0 recorded.
- [ ] YouTube channel verified for upload.

## 18.2 Before feature freeze (Sun Nov 29, 20:00)

- [ ] Core loop on hosted URL: sample → scan → approve → cloud → Inspector.
- [ ] All four modes in Playground with observed sources.
- [ ] Fail-closed moment works (edit after approval).
- [ ] Benchmark page populated with real results.
- [ ] a11y pass (axe, keyboard).
- [ ] CSP enforcing (or Report-Only with documented reason).
- [ ] `kill_cloud_runs` tested; budget alert verified.
- [ ] No `VERIFY` markers left in `inference/`.

## 18.3 Submission checklist (Mon Nov 30, before 18:00)

- [ ] README: How to test first; "Where Firebase AI Logic is called"; limitations; license; built-during-hackathon note.
- [ ] Hosted URL works in a clean profile.
- [ ] YouTube video **public**, **< 3:00**, English/captions, link copied.
- [ ] Devpost: platform = Web; description; tags; links; screenshots; testing instructions.
- [ ] Judge debug token created and placed privately (or omitted if form lacks a private field).
- [ ] Repo public; license visible; tag `submission-2026-11-30` pushed.
- [ ] `check:secrets` passes; no tokens in bundle/history.
- [ ] Submitted **≥ 4 hours early**; verified page in incognito.

## 18.4 Final sanity questions

1. Can a stranger understand the product in 10 seconds from the video's first frame?
2. Is the **observed** inference source visible and true in every place it's shown?
3. Does the app **fail closed** when approval, attestation, or source verification fails?
4. Would a judge cloning the repo find Firebase AI Logic **imported and called** within one minute?
5. Is every claim in the description backed by something in the repo or the benchmark?

---

*End of Infra.md. If anything here conflicts with the Official Rules on the Devpost page, the Official Rules win.*
