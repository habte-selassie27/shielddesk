# ShieldDesk — AGENTS.md

## Mission
Build a polished privacy-first AI document workspace for BuildHybridAI 2026. Users inspect confidential text locally, approve a sanitized payload, and obtain deeper cloud analysis. The product must demonstrate real Firebase AI Logic hybrid inference, not a simulated model router.

## Product scope
Primary audience: professionals handling confidential documents, especially small businesses and financial operations. MVP: paste/import text, local analysis, redaction review, approved cloud analysis, offline workspace, inference inspector and privacy audit. Android is a stretch goal after web acceptance. Do not claim regulatory compliance or guaranteed anonymization.

## Stack and repository
Next.js App Router, React, strict TypeScript, Tailwind, accessible component primitives, Firebase AI Logic, App Check, Authentication, Firestore, Remote Config, IndexedDB, Zod, Vitest and Playwright. Use npm and commit lockfile. Verify current official SDK APIs before coding; do not invent hybrid configuration methods or telemetry fields.

```text
app/                 routes and layouts
components/          UI primitives and feature components
src/domain/          typed entities and policies
src/privacy/         local detection and redaction
src/inference/       Firebase adapter and routing
src/storage/         IndexedDB and Firestore adapters
src/features/        workspace, audit, analytics
firebase/            rules and emulator configuration
tests/               unit, integration and end-to-end
```

## Agent operating contract
- Read AGENTS.md, UI.md, Backend.md and Infra.md before implementation.
- Inspect existing code before changes; preserve working functionality.
- Implement vertical slices with real runtime integrations, not static mock dashboards.
- Keep raw content in browser-local storage; no server actions receiving raw documents.
- Never allow automatic fallback for raw or unapproved content. If verified local-only execution is unavailable, block model processing and offer deterministic local redaction.
- Use the official hybrid SDK for approved sanitized prompts. If execution mode cannot be observed, label it unknown; never infer it from latency.
- No hard-coded secrets, fake metrics, fabricated model responses or hidden demo switches.
- Keep all external transmission explicit, including analytics and synchronization. No raw text in logs, crash reports, URLs or Firestore.
- Every change must pass typecheck, lint and relevant tests. Document limitations honestly.

## Build order and milestones
| Date | Deliverable | Exit gate |
|---|---|---|
| Nov 25 | SDK spike, App Check, local capability probe | Real local and cloud execution tested on supported hardware |
| Nov 26 | Local workspace and privacy pipeline | Raw content never reaches network |
| Nov 27 | Review and approval, hybrid analysis | Approved payload hash matches dispatched payload |
| Nov 28 | Inspector, audit, analytics | Metrics are observed, not fabricated |
| Nov 29 | Accessibility, offline tests, optional Android | Web release gates pass before Android |
| Nov 30 | Deploy, README, public video, submission | Reproducible public demo |

Deadline Dec 1 2026 01:00 GMT+3. Freeze features by Nov 29. Reserve Nov 30 for submission.

## Acceptance gates
1. Real Firebase AI Logic import and runtime invocation in repository.
2. Supported local device demonstrates offline inference; unsupported devices show truthful capability status.
3. Sensitive raw prompt cannot reach cloud even on errors, retries or capability changes.
4. User sees exact outbound application payload, approves it, and edits invalidate approval.
5. Cloud failure retains local work and offers explicit retry.
6. App works with keyboard, mobile viewport and screen readers.
7. No raw content in Firestore, logs, telemetry or network traces during tests.
8. Public Apache-2.0 licensed repo with setup instructions and English demo under three minutes.

## Definition of done
A feature is done only when wired to real data, loading/error/empty states exist, tests pass, and security boundaries are verified. Use synthetic demo documents only. Do not prioritize extra features over these gates.
