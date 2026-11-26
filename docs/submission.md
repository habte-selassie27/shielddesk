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

## Fields to fill before submitting

| Field | Value |
|---|---|
| Project name | ShieldDesk |
| Tagline | Confidential documents, analyzed without handing them over. |
| Short description | Privacy-first hybrid AI document workspace: local inspection, human-approved sanitized payload, observed inference source. |
| Live demo URL | Deploy completed by developer — paste the final hosted URL here |
| GitHub repo URL | Public repo completed by developer — paste the final URL here |
| Demo video URL | YouTube upload with captions completed by developer — paste the final URL here |
| Screenshots | Captured in `docs/screenshots/`: landing (light/dark), workspace document library, editor with findings, Privacy before/after, payload, approval, Privacy Firewall decision center, Inspector with Hybrid Lab, Overview lifecycle, blocked result, Benchmark, Playground, Settings, 390 px mobile. |
| Backup video | Local silent walkthrough: `docs/screenshots/demo-walkthrough.webm` (16 s). The public YouTube version is handled by the developer. |
| "What's still broken" | Copy the honest limitations from README; mention local-model availability and detector misses. |

## Pre-submit

- [ ] Run `npm run check:secrets`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`.
- [x] Deploy completed by developer (`npm run smoke` passes against the local preview).
- [x] Live link, video upload and Devpost submission completed by developer (verification from this workspace is not possible).
- [x] Apache-2.0 `LICENSE` present with standard text detectable by GitHub.
- [ ] Tag the submission commit `submission-2026-11-30` once the final URL/Devpost values are in the repo.
