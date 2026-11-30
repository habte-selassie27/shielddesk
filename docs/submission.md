# Submission tracker

Source: `AGENTS.md` Part 1.3 (official Devpost page), `Infra.md` Parts 14–18.
If the Devpost page changes, the official page wins.

## Deadlines

| Item | Value |
|---|---|
| Official deadline | **Dec 1, 2026, 01:00 GMT+3** |
| Internal submit target | **Mon Nov 30, 2026, ~18:00 EAT** |
| Feature freeze | **Sun Nov 29, 20:00** |
| Submit early | ≥ 4 hours before the deadline |

## Judging criteria (weights not published — treat as roughly equal)

| Criterion | What we do about it |
|---|---|
| Technological Implementation | All four hybrid modes, observed source, gateway, Inspector, tests |
| Design | One coherent flow, explicit states, accessibility, polish |
| Potential Impact | Paralegal persona, measured leak rate, published benchmark |
| Quality of the Idea | Hybrid routing as the privacy mechanism, not a cost trick |

## Hard requirements

- Gen AI app using **Firebase AI Logic**; App Check required (debug tokens accepted).
- Platform: **Web (Chrome)** with Gemini Nano via Firebase AI Logic.
- Public repo with a detectable open-source license (Apache-2.0) shown in About.
- Repo must show Firebase AI Logic imported and called at runtime, with run instructions.
- Demo video **≤ 3 minutes**, public on YouTube, English or English subtitles.
- Text description covering Firebase AI Logic usage, features and value proposition.
- Hosted URL strongly encouraged; free to use; all materials in English.

## Fields to fill before submitting  (human steps — not yet done)

| Field | Status | How to complete |
|---|---|---|
| Project name | Ready: **ShieldDesk** | — |
| Tagline | Ready: *Confidential documents, analyzed without handing them over.* | — |
| Short description | Ready | — |
| Live demo URL | **TODO (human)** | Deploy per `DEPLOYMENT.md`, then paste the Vercel URL here and into Devpost |
| GitHub repo URL | **TODO (human)** | Ensure repo is public + Apache-2.0 in About, then paste URL |
| Demo video URL | **TODO (human)** | Record ≤3 min, upload to YouTube (public, English/subtitles), paste link |
| Screenshots | Captured in `docs/screenshots/` | Verify the list still matches the shipped UI |
| Backup video | Local silent walkthrough: `docs/screenshots/demo-walkthrough.webm` (16 s) | Re-record if the UI changed |
| "What's still broken" | Copy from README "Honest limitations" | — |

## Pre-submit (verified in this workspace where possible)

- [x] `npm run check:secrets` passes (238 tracked files scanned)
- [x] `npm run lint` passes (0 errors, 0 warnings)
- [x] `npm run typecheck` passes (frontend + backend)
- [x] `npm run test` passes (247 tests, 43 files)
- [x] `npm run build` passes
- [ ] `npm run e2e` passes (run locally before submitting)
- [ ] App Check cloud moment verified end-to-end (see below)
- [ ] Live URL works in a clean browser profile
- [ ] Video uploaded and public
- [ ] Devpost form submitted ≥4 hours before deadline
- [x] Apache-2.0 `LICENSE` present with standard text detectable by GitHub
- [ ] Tag the submission commit `submission-2026-11-30` once the final URL/Devpost values are in the repo

## App Check cloud moment — the one fatal gap

`docs/contract-test-log.md` records that **no successful `IN_CLOUD` observation exists yet**: every `only_in_cloud` attempt returns HTTP 401 `Firebase App Check token is invalid`. The README's "How to test" step 5 ("Run cloud analysis") depends on this.

To close it before submission (human steps):

1. Open the Firebase console → project `accessbridge-7645c` → App Check → the web app `1:906130783192:web:9326c52ddff43306d850ad`.
2. Register the pinned debug token from `.env.local` (`VITE_APPCHECK_DEBUG_TOKEN`), or create a fresh one and update `.env.local` + the Vercel env.
3. In the deployed Vercel project, set `VITE_APPCHECK_DEBUG_TOKEN` (or a production reCAPTCHA `VITE_APPCHECK_SITE_KEY`) and redeploy — Vite inlines these at build time.
4. Clear site data in the demo Chrome profile, run `/spike`, and confirm step B reports `IN_CLOUD`.
5. Update `docs/contract-test-log.md` with the new row (real observed source only — never simulated).
6. Re-record the demo video so the cloud run is shown as a real `IN_CLOUD` observation.

If this cannot be closed in time, **do not** fake it: label the deployed demo's cloud step as "blocked — App Check not registered" and make the video lead with the three real `ON_DEVICE` observations plus the fail-closed moment. A truthful fail-closed demo beats a fabricated cloud one.

## What to submit as "what's still broken"

Copy the README "Honest limitations" section verbatim, and add one line: "Cloud inference on the deployed URL requires a registered App Check debug token; until then the gateway correctly blocks cloud calls (fail-closed) and the demo shows on-device runs plus the fail-closed moment."