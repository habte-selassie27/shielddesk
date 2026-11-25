# UI.md — ShieldDesk

> Design specification for the ShieldDesk web app (Chrome, desktop-first, responsive).
> Companion to `AGENTS.md` (invariants, architecture), `Backend.md` (services), `Infra.md` (deploy and submission).

**Why this file matters for judging.** BuildHybridAI scores **Design** as: *"a complete, coherent product experience, not just a technical proof of concept."* It also scores **Technological Implementation** on how effectively hybrid inference is used. In ShieldDesk the UI is where hybrid inference becomes *visible*: every screen tells the user **where their data is** and **where inference really ran**.

---

## TABLE OF CONTENTS

1. Design goals and principles
2. Audience, persona, and tone
3. Design language (tokens, type, icons, motion)
4. Layout system and app shell
5. Shared components (spec + props)
6. Screen specs: Landing
7. Screen specs: First-run capability check
8. Screen specs: Workspace (the product)
9. Screen specs: Inspector, Playground, Audit, Overview, Benchmark, Settings
10. State machines and flows
11. Microcopy catalog
12. Interaction details (keyboard, paste, drag and drop, focus)
13. Accessibility specification
14. Responsive behavior and unsupported browsers
15. Presentation / Judge mode
16. Test IDs and visual QA
17. Implementation snippets
18. Design review checklist

---

# 1. DESIGN GOALS AND PRINCIPLES

## 1.1 Goals

1. **Make the privacy boundary visible.** At any moment the user can answer: *Where is my raw text? What would the cloud receive? Where did that last answer come from?*
2. **One coherent flow.** Write → Scan → Review → Approve → Analyze. The UI always shows where you are in that flow and what unlocks the next step.
3. **Honest by construction.** Never show "on-device" for something that ran in the cloud. Never show optimistic capability. Show unknowns as unknowns.
4. **Demo in 90 seconds.** A judge on a laptop should reach the first "wow" (findings light up, payload preview, observed source badge) without reading anything.
5. **Calm, professional, trustworthy.** Legal/compliance users. No playful gimmicks in the core flow.

## 1.2 Principles

| # | Principle | Practical meaning |
|---|---|---|
| P1 | **Trust through visibility** | A persistent *Data location strip* appears on every app screen. |
| P2 | **Show the proof, not the claim** | Replace "secure" with specifics: hash, revision, expiry, observed source. |
| P3 | **Human in charge** | The model proposes; the user disposes. Nothing is sent without an explicit approval click. |
| P4 | **Fail closed, say why** | Blocks are explained in plain language with a recovery action. |
| P5 | **Progressive disclosure** | Default view is simple; details (hashes, ids, latencies) sit one click away in drawers. |
| P6 | **Speed is a feature** | Local scan feels instant (<300 ms for 10k chars). No spinners for things that should be instant. |
| P7 | **Accessible by default** | Keyboard, screen reader, contrast, reduced motion. The theme of many hackathons is access; ours should pass its own test. |
| P8 | **One memorable moment** | The "edit one character → approval dies → blocked" moment is the signature interaction. Design it to land. |

## 1.3 Non-goals

- No marketing-heavy landing page. One screen, then the product.
- No onboarding tour with multiple modals. One optional capability check.
- No mobile-first redesign. The on-device model targets **Chrome desktop**; mobile is "usable, degraded" (see §14).
- No custom illustration set. Use simple SVG diagrams and icons.

---

# 2. AUDIENCE, PERSONA, TONE

## 2.1 Primary persona: Maya, in-house paralegal

- Handles vendor agreements, employment letters, NDAs.
- Cannot paste client names, IBANs, or API keys into a cloud AI tool.
- Wants: speed, defensible process, an audit trail she can show a manager.
- Fears: accidental leak; not knowing what the AI did with her text.
- Tech comfort: high with Office/Chrome, low with developer concepts. **Avoid jargon** (say "device model", not "Gemini Nano inference backend").

## 2.2 Secondary persona: Daniel, clinic admin

- Documents contain patient identifiers.
- Needs very clear "what leaves my computer" messaging.

## 2.3 Tone of voice

| Do | Don't |
|---|---|
| "Raw text stays on this device." | "Military-grade security." |
| "Verified: ran on this device." | "100% private." |
| "Blocked: the document changed after approval." | "Oops! Something went wrong." |
| "Review what will be sent." | "Let's get started!" |

Never claim regulatory compliance. Never use the word "guaranteed".

---

# 3. DESIGN LANGUAGE

## 3.1 Color tokens (CSS variables)

Dark theme is default (documents on dark reduce glare, and it photographs well on video). Light theme is supported.

```css
:root,
[data-theme="dark"] {
  /* surfaces */
  --bg:            #0a0e14;
  --bg-elev-1:     #0f1520;
  --bg-elev-2:     #141c2a;
  --bg-elev-3:     #1a2436;
  --overlay:       rgba(5, 8, 12, 0.72);

  /* borders and dividers */
  --border:        #1f2a3a;
  --border-strong: #2b3a50;

  /* text */
  --text:          #e8eef6;
  --text-muted:    #9db0c6;
  --text-faint:    #6f8299;
  --text-inverse:  #0a0e14;

  /* brand accent */
  --accent:        #7c9cff;
  --accent-hover:  #96b0ff;
  --accent-press:  #6482e8;
  --accent-soft:   rgba(124, 156, 255, 0.14);

  /* semantic: where data lives */
  --local:         #34d399;   /* on-device, safe */
  --local-soft:    rgba(52, 211, 153, 0.14);
  --cloud:         #60a5fa;   /* in-cloud */
  --cloud-soft:    rgba(96, 165, 250, 0.14);
  --warn:          #fbbf24;   /* needs review / unknown */
  --warn-soft:     rgba(251, 191, 36, 0.14);
  --danger:        #f87171;   /* blocked / critical */
  --danger-soft:   rgba(248, 113, 113, 0.14);
  --sim:           #94a3b8;   /* simulated / demo output */
  --sim-soft:      rgba(148, 163, 184, 0.16);

  /* finding highlight colors (type-coded, always with icon + label too) */
  --hl-critical:   rgba(248, 113, 113, 0.28);
  --hl-high:       rgba(251, 146, 60, 0.26);
  --hl-medium:     rgba(251, 191, 36, 0.24);
  --hl-low:        rgba(148, 163, 184, 0.22);

  /* focus ring */
  --focus:         #a5b8ff;

  --radius-sm: 6px;
  --radius:    10px;
  --radius-lg: 16px;
  --shadow-1:  0 1px 2px rgba(0,0,0,.35);
  --shadow-2:  0 8px 24px rgba(0,0,0,.40);
}

[data-theme="light"] {
  --bg: #f6f8fb; --bg-elev-1: #ffffff; --bg-elev-2: #f1f5fa; --bg-elev-3: #e8eef6;
  --overlay: rgba(15, 23, 42, 0.45);
  --border: #dde5ef; --border-strong: #c3cfde;
  --text: #0f172a; --text-muted: #475569; --text-faint: #64748b; --text-inverse: #ffffff;
  --accent: #3d5afe; --accent-hover: #2f49d8; --accent-press: #2438b0; --accent-soft: rgba(61, 90, 254, 0.10);
  --local: #059669; --local-soft: rgba(5, 150, 105, 0.10);
  --cloud: #2563eb; --cloud-soft: rgba(37, 99, 235, 0.10);
  --warn: #b45309; --warn-soft: rgba(180, 83, 9, 0.10);
  --danger: #b91c1c; --danger-soft: rgba(185, 28, 28, 0.10);
  --sim: #475569; --sim-soft: rgba(71, 85, 105, 0.12);
  --hl-critical: rgba(220, 38, 38, 0.22); --hl-high: rgba(234, 88, 12, 0.20);
  --hl-medium: rgba(217, 119, 6, 0.20); --hl-low: rgba(100, 116, 139, 0.18);
  --focus: #3d5afe;
  --shadow-1: 0 1px 2px rgba(15,23,42,.08); --shadow-2: 0 8px 24px rgba(15,23,42,.12);
}
```

Contrast rules:

- Body text on `--bg-elev-1`: ≥ 7:1 (AAA) in both themes.
- Muted text on any surface: ≥ 4.5:1 (AA).
- Semantic colors used as text must meet 4.5:1 on their soft backgrounds; if not, use `--text` with a colored icon/border instead.
- **Never encode meaning by color alone.** Every semantic color is paired with an icon and a text label.

## 3.2 Semantic color usage map

| Meaning | Color | Icon (lucide) | Label example |
|---|---|---|---|
| On-device / local verified | `--local` | `shield-check` / `cpu` | "On this device" |
| In cloud / approved payload | `--cloud` | `cloud` | "In the cloud" |
| Needs review / unknown | `--warn` | `triangle-alert` / `circle-help` | "Needs review", "Unverified" |
| Blocked / critical | `--danger` | `octagon-x` / `lock` | "Blocked" |
| Simulated / demo | `--sim` | `flask-conical` | "Scripted demo output" |
| Neutral info | `--text-muted` | `info` | — |

## 3.3 Typography

- **UI font:** Inter (variable), self-hosted via `@fontsource-variable/inter`. No remote font requests (privacy and offline).
- **Mono font:** JetBrains Mono (self-hosted) for payloads, hashes, placeholders.

| Token | Size / line | Weight | Use |
|---|---|---|---|
| `display` | 40/48 | 700 | Landing headline |
| `h1` | 28/36 | 650 | Page titles |
| `h2` | 20/28 | 650 | Section titles |
| `h3` | 16/24 | 600 | Card titles |
| `body` | 15/24 | 450 | Default |
| `body-sm` | 13/20 | 450 | Secondary |
| `caption` | 12/16 | 500 | Badges, meta |
| `mono` | 13.5/22 | 450 | Document text, payload |

Document editor text uses **mono 14/24** with generous line height; highlight overlays must align pixel-perfect (see §17.2).

## 3.4 Spacing and layout scale

- 4px base unit. Scale: 4, 8, 12, 16, 20, 24, 32, 40, 56, 72.
- Card padding: 16 (compact) / 20 (default) / 24 (feature).
- Section gaps: 24. Page gutters: 24 desktop, 16 tablet, 12 mobile.
- Max content width: 1440 for Workspace; 1100 for reading pages (Audit, Settings); Landing 1200.

## 3.5 Iconography

- Library: `lucide-react` (tree-shaken, per-icon imports).
- Stroke 1.75, size 16 (inline), 20 (buttons), 24 (headers).
- Every icon-only button has `aria-label` and a tooltip.

## 3.6 Elevation and surfaces

- Page = `--bg`. Panels = `--bg-elev-1` with 1px `--border`. Popovers/menus = `--bg-elev-2` + `--shadow-2`. Dialogs = `--bg-elev-2` over `--overlay`.
- Avoid heavy shadows in dark mode; use borders for separation.

## 3.7 Motion

| Interaction | Duration | Easing | Notes |
|---|---|---|---|
| Hover/press | 120 ms | ease-out | color/border only |
| Panel/tab switch | 180 ms | ease-in-out | opacity + 4px translate |
| Finding highlight appear | 220 ms staggered 12 ms | ease-out | cap total at 400 ms |
| Approval countdown ring | linear | — | updates each second |
| **Approval invalidated** | 320 ms | ease-in-out | card border flashes `--danger`, a short horizontal shake (±4px, 2 cycles) |
| Toast | 200 ms in / 160 ms out | ease | |

`@media (prefers-reduced-motion: reduce)`: remove shake/stagger/translate; keep opacity fades ≤ 100 ms.

---

# 4. LAYOUT SYSTEM AND APP SHELL

## 4.1 Breakpoints

| Name | Min width | Behavior |
|---|---|---|
| `sm` | 640 | single column, bottom sheet for side panels |
| `md` | 768 | collapsed sidebar (icons), single-column workspace with tabs under the editor |
| `lg` | 1024 | sidebar expanded, two-column workspace (60/40) |
| `xl` | 1280 | two-column workspace (58/42), wider tables |
| `2xl` | 1536 | max-width container centered |

## 4.2 App shell wireframe (desktop ≥ 1024)

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ ◈ ShieldDesk     [Local AI ● Available] [Cloud ● Reachable] [App Check ● OK]   ☀/☾   Demo [ ]│  Topbar 56px
├───────────────┬──────────────────────────────────────────────────────────────────────────────┤
│  Overview     │ ┌──────────────────────────────────────────────────────────────────────────┐ │
│  Workspace    │ │ 🛡 Raw text: on this device only  →  Cloud receives: approved payload only │ │  Data strip 36px
│  Inspector    │ └──────────────────────────────────────────────────────────────────────────┘ │
│  Playground   │                                                                              │
│  Audit        │   Page content                                                               │
│  Benchmark    │                                                                              │
│  Settings     │                                                                              │
│               │                                                                              │
│  ───────────  │                                                                              │
│  v0.1 · Apache│                                                                              │
└───────────────┴──────────────────────────────────────────────────────────────────────────────┘
   Sidebar 232px (64px collapsed)
```

## 4.3 Topbar contents

Left to right: logo + wordmark (links to `/`), capability pills, spacer, **Demo Mode** switch (with tooltip), theme toggle, help menu (How it works, Keyboard shortcuts, Privacy statement, Repo link).

## 4.4 Data location strip (persistent)

States:

| State | Copy | Style |
|---|---|---|
| Idle | "Raw text stays on this device. The cloud only receives text you approve." | `--local-soft` bg, `shield-check` |
| Payload ready (unapproved) | "Nothing has been sent. Review the payload, then approve." | `--warn-soft` |
| Approved | "Approved payload ready for the cloud. Expires in {mm:ss}." | `--cloud-soft` |
| Cloud run in flight | "Sending the approved payload to the cloud…" | `--cloud-soft`, animated dots (static if reduced motion) |
| Local-only run | "Running on this device. No network used." | `--local-soft` |
| Blocked | "Blocked: {reason}. Nothing was sent." | `--danger-soft` |
| Offline | "Offline. Cloud actions are paused; local features still work." | `--warn-soft` |

The strip is a `role="status"` live region (polite). It updates on state change only.

---

# 5. SHARED COMPONENTS

All components are in `frontend/src/components/ui` (primitives) or `components/domain` (ShieldDesk-specific). Props below are authoritative.

## 5.1 Primitives

### Button

```ts
interface ButtonProps {
  variant: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;       // shows spinner, sets aria-busy, disables click
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
  disabledReason?: string; // rendered in tooltip AND aria-describedby when disabled
}
```

Rules: min height 36 (md) / 44 on touch; disabled buttons never use `disabled` alone without `disabledReason` for primary flow actions (Approve, Run). A disabled primary button must always explain *why* on hover/focus.

### Badge

Variants: `local`, `cloud`, `warn`, `danger`, `sim`, `neutral`. Always includes icon + text. Size `sm` (caption) or `md`.

### Toggle / Checkbox

Visible label required. Toggle uses `role="switch"` with `aria-checked`. Focus ring 2px `--focus` offset 2px.

### Tabs

Roving tabindex, arrow-key navigation, `aria-selected`. Tab panels are lazy-mounted but keep state when switching (do not reset scroll or toggles).

### Dialog

Focus trap, `aria-modal`, ESC closes unless `blocking` (secret unlock, clear data). Return focus to trigger.

### Toast

Max 3 visible. Errors persist until dismissed; success auto-dismiss 4 s. Announce via polite live region (errors assertive).

### Table

Sticky header, row hover, keyboard row focus, `aria-sort`. Empty state slot.

### Skeleton, Progress, Banner, EmptyState, CopyButton, KeyValue, Stat

- **Banner:** `info | warn | danger | success`, dismissible optionally, with an action slot.
- **CopyButton:** copies text, shows "Copied" for 1.5 s, announces via live region.
- **KeyValue:** two-column definition list, mono values.

## 5.2 Domain components

### InferenceBadge

```ts
interface InferenceBadgeProps {
  source: 'ON_DEVICE' | 'IN_CLOUD' | 'UNKNOWN' | 'SIMULATED';
  verified?: boolean; // true when observed from SDK
  size?: 'sm' | 'md';
}
```

| Source | Text | Icon | Color |
|---|---|---|---|
| ON_DEVICE | "On this device" | `cpu` | local |
| IN_CLOUD | "In the cloud" | `cloud` | cloud |
| UNKNOWN | "Unverified" | `circle-help` | warn |
| SIMULATED | "Scripted demo" | `flask-conical` | sim |

A tooltip explains: "Observed from the SDK response, not assumed."

### CapabilityPills

Three pills in Topbar: **Local AI**, **Cloud**, **App Check**. Each shows a status dot + label and opens a popover with details and a "Re-check" action.

| Local AI state | Pill text | Dot |
|---|---|---|
| available | "Local AI ready" | local |
| downloadable | "Local AI: download needed" | warn |
| downloading | "Local AI: downloading {n}%" | warn (animated) |
| unavailable | "Local AI unavailable" | faint |
| unknown | "Local AI: checking…" | faint |

### ModeSelector

Segmented control with four modes. Props:

```ts
interface ModeSelectorProps {
  value: InferenceMode;
  onChange(m: InferenceMode): void;
  sensitivity: Sensitivity;           // drives allowed/blocked states
  caps: CapabilityReport;
}
```

Each option shows: label, one-line description, and a lock icon with tooltip when forbidden for the current sensitivity (reason from `isModeAllowed`). Forbidden options remain visible (education) but not selectable.

| Option | Label | Description |
|---|---|---|
| only_on_device | "Only on this device" | Never leaves your computer |
| prefer_on_device | "Prefer this device" | May use the cloud if no local model |
| prefer_in_cloud | "Prefer cloud" | May use the device if offline |
| only_in_cloud | "Only in the cloud" | Always the cloud |

### Stepper

Five steps: **Write · Scan · Review · Approve · Analyze**. Each step has states `todo | current | done | blocked`. Clicking a done step scrolls/focuses its panel. A blocked step shows a tooltip with the reason. Orientation horizontal ≥ md, compact (numbered dots) below.

### FindingRow

```ts
interface FindingRowProps {
  finding: Finding;
  revealed: boolean;                 // local reveal of the raw value
  onToggleRedact(id: FindingId, next: boolean): void;
  onReveal(id: FindingId): void;
  onFocusInDocument(id: FindingId): void;
}
```

Layout: `[type icon + label] [masked value] [source badge: Rule | Local AI | You] [confidence meter] [lock?] [Redact toggle]`.

- Masked value format: first 2 chars + `•••` + last 2 (e.g. `ma•••om`). Never mask by length-only for short values (<5 chars: show `••••`).
- Clicking the row scrolls the document to the span and pulses the highlight.
- Locked rows show a lock icon; toggling opens the Secret Unlock dialog.

### PayloadPreview

- Monospace, line-wrapped, with placeholders highlighted as chips (`[EMAIL_1]`). Chips are **not** editable.
- Header: char counts (original → sanitized), redaction count, hash (first 8, copy for full), "Copy payload".
- Footer note: "This is exactly what the cloud would receive."
- If any critical finding is not redacted, a `danger` banner is pinned at the top of the preview.

### ApprovalCard

```ts
interface ApprovalCardProps {
  state: 'none' | 'ready' | 'approved' | 'expired' | 'revoked' | 'used' | 'invalidated';
  hashShort?: string;
  revision?: number;
  expiresAt?: number;
  onApprove(): void;
  onRevoke(): void;
  onReapprove(): void;
  disabledReason?: string;
}
```

| State | Look | Actions |
|---|---|---|
| none | muted, "Build a payload first" | — |
| ready | neutral border, hash + revision shown | **Approve** |
| approved | `--cloud` border, countdown ring | **Run cloud analysis**, Revoke |
| expired | `--warn` border | **Re-approve** |
| revoked | neutral | **Approve** |
| used | neutral, "Approval used. Approve again to run again." | **Approve** |
| invalidated | `--danger` flash then neutral | message: "The document changed. Approval revoked." |

Countdown is mm:ss text plus a thin ring; text is the accessible source (ring is decorative `aria-hidden`).

### RunCard / InspectorRow

Shows: task, requested mode, **observed** `InferenceBadge`, model label, latency, status badge, time. Click opens the Inspector drawer.

### SecretUnlockDialog

- Title: "This looks like a secret"
- Body: "Sending API keys, card numbers, or similar secrets to any cloud service is unsafe. ShieldDesk locks them by default."
- Requires typing `UNLOCK` (case-sensitive) to enable the destructive button "Allow sending".
- Confirm writes audit `secret_unlock_confirmed`. Cancel keeps it locked.

### EmptyState

Icon, headline, one-sentence help, one primary action. Never empty without an action.

### DemoBadge

When Demo Mode is on, any simulated content shows `Badge sim` "Scripted demo output" adjacent to the output (INV-31).


---

# 6. SCREEN SPEC: LANDING (`/`)

**Goal:** explain the product in one screen, then get the judge into the workspace in one click.

## 6.1 Wireframe (desktop)

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ ◈ ShieldDesk                                              How it works   GitHub   [Open app] │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                              │
│   Confidential documents,                         ┌─────────────────────────────────────┐    │
│   analyzed without                                │  THIS DEVICE                        │    │
│   handing them over.                              │  ┌───────────────────────────────┐  │    │
│                                                   │  │ Raw document                  │  │    │
│   ShieldDesk inspects your text on your           │  │ names · IBAN · key · email    │  │    │
│   device first. The cloud only sees what          │  └──────────────┬────────────────┘  │    │
│   you approve.                                    │      scan · redact · review         │    │
│                                                   │                 ▼                   │    │
│   [ Open the workspace ]  [ Try with a sample ]   │        ◆ APPROVAL GATE ◆            │    │
│                                                   │   hash-bound · expires · single-use │    │
│   Real hybrid inference with Firebase AI Logic    │                 ▼                   │    │
│                                                   │  CLOUD  sanitized payload only      │    │
│                                                   └─────────────────────────────────────┘    │
│                                                                                              │
│   ┌───────────────────┐  ┌───────────────────┐  ┌────────────────────────┐                   │
│   │ Fails closed      │  │ Approval you can  │  │ Observed, not assumed  │                   │
│   │ Blocked sends are │  │ verify            │  │ See where every answer │                   │
│   │ counted & shown   │  │ Bound to a hash   │  │ actually ran           │                   │
│   └───────────────────┘  └───────────────────┘  └────────────────────────┘                   │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

## 6.2 Content

- **Headline (display):** "Confidential documents, analyzed without handing them over."
- **Subhead:** "ShieldDesk inspects your text on your device first. The cloud only sees what you approve."
- **Primary CTA:** "Open the workspace" → `/app/workspace`.
- **Secondary CTA:** "Try with a sample" → creates the sample document and opens it, with Demo Mode **off** by default (real path).
- **Credibility line (caption):** "Built on Firebase AI Logic hybrid inference. Open source (Apache-2.0)."
- **Diagram:** SVG, three stacked zones (device, gate, cloud) with arrows; inline, themed by CSS variables; `role="img"` with a text alternative.
- **Trust cards (3):** Fails closed · Approval you can verify · Observed, not assumed. One sentence each. No icons beyond lucide.

## 6.3 Behavior

- No sign-in. Anonymous auth happens silently when the workspace opens.
- Landing never calls the AI. No Firebase init until the app route loads (keeps first paint fast).
- Keyboard: Tab order = logo → How it works → GitHub → Open app → primary CTA → secondary CTA → cards.
- LCP target < 1.5 s on a laptop.

## 6.4 Unsupported browser variant

If the browser is not Chrome-compatible for local AI, Landing still works, with a small `info` banner: "Local AI needs Chrome on desktop. You can still explore scanning, approval, and cloud analysis." (See §14.)

---

# 7. SCREEN SPEC: FIRST-RUN CAPABILITY CHECK

Shown once on first workspace open (dismissible, re-openable from Settings). Purpose: set honest expectations about the on-device model, and let the user prepare it.

## 7.1 Dialog layout

```
┌──────────────────────────────────────────────────────────┐
│  Set up local analysis                              ✕    │
│  ──────────────────────────────────────────────────────  │
│  ● Browser       Chrome 1xx             ✓ Supported       │
│  ● Local model   Downloadable (size varies)  [Prepare]    │
│  ● Cloud         Reachable                ✓               │
│  ● App Check     Token OK                 ✓               │
│                                                          │
│  What this means                                         │
│  Local analysis keeps raw text on this device. If the    │
│  local model isn't available, ShieldDesk still scans     │
│  with rules and never sends raw text to the cloud.       │
│                                                          │
│  [ Skip for now ]                      [ Continue ]      │
└──────────────────────────────────────────────────────────┘
```

## 7.2 Rules

- Each row has: status icon, label, value, optional action.
- **Prepare** triggers the model download via the SDK/browser if supported; shows a progress bar with percentage; announces progress milestones (25/50/75/100) to screen readers.
- Download copy: "This may download a large file. You can keep working; rules-based scanning is available right now."
- If unsupported: show the exact reason (browser too old, hardware, flag) and a link to docs (VERIFY the URL). Never say "your computer is too slow" unless the browser reports it.
- **Continue** is always enabled. Do not block the product behind the local model.
- Re-check button re-runs `detectCapability()`.

---

# 8. SCREEN SPEC: WORKSPACE (`/app/workspace` and `/app/workspace/:docId`)

This is the product. Spend most design effort here.

## 8.1 Document list (`/app/workspace`)

- Grid/list of documents: title, created, size (chars), redaction count (if scanned), status chip (`Not scanned`, `Scanned`, `Approved`, `Analyzed`).
- Actions: **New document**, **Load sample** (3 samples), **Import** (.txt/.md), delete (confirm).
- Empty state: "Paste or drop text. Nothing leaves your device until you approve it." + buttons **Load sample** and **New document**.
- Search by title (client-side).

## 8.2 Editor view wireframe (desktop ≥ 1280)

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Vendor Agreement (sample)  ✎    rev 3                         [Load sample] [Import]  [⋯]   │  Header
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│  ①Write ──── ②Scan ──── ③Review ──── ④Approve ──── ⑤Analyze                                  │  Stepper
├──────────────────────────────────────────┬───────────────────────────────────────────────────┤
│ Document                    1,842 chars  │ [Findings 14] [Payload] [Approval] [Result]       │
│ ┌──────────────────────────────────────┐ │ ┌───────────────────────────────────────────────┐ │
│ │ VENDOR SERVICES AGREEMENT            │ │ │ Scan summary                                  │ │
│ │ ...represented by Ms. ▓Selam Tadesse▓│ │ │ 11 by rules · 3 suggested by local AI         │ │
│ │ (▓selam.tadesse@northwind.example▓,  │ │ │ Local AI: ● available                         │ │
│ │ ▓+251 911 234 567▓) ...              │ │ ├───────────────────────────────────────────────┤ │
│ │ ... IBAN ▓DE89 3704 0044 0532 0130▓  │ │ │ CRITICAL (3)                                  │ │
│ │ ...                                  │ │ │ 🔒 API key   sk•••00   Rule      [ON ]        │ │
│ └──────────────────────────────────────┘ │ │ 🔒 IBAN      DE•••00   Rule      [ON ]        │ │
│ [ Scan locally ]  [ Clear highlights ]   │ │ 🔒 Card      41•••11   Rule      [ON ]        │ │
│                                          │ │ HIGH (6) …                                    │ │
│                                          │ │ MEDIUM (5) …                                  │ │
│                                          │ └───────────────────────────────────────────────┘ │
├──────────────────────────────────────────┴───────────────────────────────────────────────────┤
│ [ Build sanitized payload ]                         Next: review the payload →               │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

At `lg` (1024–1279): 60/40. At `md` and below: tabs *Document* and *Review* (right-side tabs move under the editor, see §14).

## 8.3 Header

- Editable title (inline, Enter to save, ESC cancels).
- **Revision badge** `rev N` with tooltip: "Any edit increments the revision and invalidates scans and approvals."
- Overflow menu: Rename, Duplicate, Export sanitized payload, Delete, Clear highlights.

## 8.4 Document editor

- `<textarea>` with `spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Document text"`.
- **Highlight overlay:** an absolutely-positioned mirror `<div aria-hidden="true">` behind a transparent textarea, with identical font, padding, wrapping, and scroll sync. Highlights are `<mark>` elements colored by severity.
- Clicking a highlight (or pressing Enter on a focused finding in the list) selects the corresponding finding and pulses it.
- **Editing** triggers: revision++, findings marked stale (grayed and hidden after 300 ms), approval invalidated animation if one existed, toast "Edits invalidate the scan and approval."
- Paste handling: pasted text over 24k chars shows a banner: "This document is longer than the cloud limit ({n} chars). You can still scan locally; cloud analysis needs a shorter payload."
- Drag and drop `.txt`/`.md` onto the editor: shows a drop target overlay "Drop to import (stays on this device)". Reject other types with a clear toast.
- Character counter, line counter, and "Raw text stays on this device" microcopy under the editor.

## 8.5 Scan controls

- **Scan locally** (primary). While scanning: button shows spinner, editor read-only, Stepper step 2 "current".
- Scan pipeline UI phases (inline status text under the button):
  1. "Running rules…" (immediate)
  2. "Asking the local model for extra suggestions…" (only if local AI available and enabled)
  3. "Merging results…"
- If Local AI unavailable: skip phase 2 and show in the summary: "Local AI unavailable: rules-only scan."
- Cancel button during local AI phase (aborts the model call; rules results are kept).
- After scan: focus moves to the Findings tab heading; live region announces "Scan complete. 14 findings."

## 8.6 Findings tab

Layout: summary → filters → grouped list.

**Summary card**

- "{n} findings: {r} by rules, {a} suggested by local AI, {u} added by you."
- Local AI status line with `InferenceBadge` for the suggestion run (observed `ON_DEVICE`) or "unavailable".
- Buttons: **Redact all high+**, **Reset to defaults**.

**Filters (chips):** Type (multi-select), Source (Rule/Local AI/You), Severity, "Needs review" (un-redacted or low confidence).

**Groups:** Critical, High, Medium, Low (collapsible, remember state).

**Add manually:** select text in the editor → floating "Redact selection" button → creates a `source='user'` finding (type `CUSTOM_TERM` or chosen from a small menu). Shortcut: `Ctrl/Cmd + Shift + R`.

**Row details drawer** (click chevron): detector id/version, confidence, span offsets, note from merge. Never shows more than the masked value unless the user reveals locally (eye icon, session only, auto-hides after 10 s).

## 8.7 Payload tab

- Top: `Stat` row — Original chars · Sanitized chars · Redactions · Hash (short).
- Body: `PayloadPreview` (see §5.2).
- Controls: **Copy payload**, **Download .txt (sanitized)**, toggle "Show original positions" (diff mode: struck-through original beside placeholder; originals masked unless revealed).
- Empty: "Run a scan, then build the payload."
- Stale (revision mismatch): banner "The document changed. Rebuild the payload." with **Rebuild** button.
- Over cap: `danger` banner with chars over limit and guidance.
- Un-redacted critical findings: red pinned banner listing counts by type.

## 8.8 Approval tab

- `ApprovalCard` plus an explanatory block:

  > **What you're approving**
  > Only the sanitized text on the Payload tab. The approval is tied to its fingerprint ({hash8}), this revision ({rev}), and expires in {mm:ss}. It works once.

- Checklist (read-only, auto-checked by state): ☑ Payload built · ☑ No critical items exposed · ☑ Payload within cloud limit · ☑ Approval not expired.
- **Task selector** (before running): Summarize · Obligations and risks · Questions to ask (radio group).
- **Run cloud analysis** button lives here and in the sticky footer; disabled with `disabledReason` when any checklist item fails.
- When approved, the Data location strip switches to the "Approved" state.

## 8.9 Result tab

- Header: task name, `InferenceBadge` (observed), latency, model label, "Verified: ran in the cloud" (green check) or "Unverified: output hidden" (red).
- Body: rendered markdown (sanitized) of the model response, with placeholder chips styled like in the payload.
- **Re-identify toggle:** "Show with original values (local only)". Off by default. When on: placeholders replaced by originals, text color shifts to a subtle `--local` underline to show these are local-only; a persistent caption "Original values are shown only on this device."
- Unknown placeholders from the model are shown with a `warn` chip and a tooltip "This placeholder wasn't in your payload."
- Buttons: Copy (copies the **currently displayed** version and says which), Run another task, Open in Inspector.
- Failed or untrusted run: red banner with error copy from the catalog and a recovery action; output not rendered.
- Demo Mode: `DemoBadge` next to the heading.

## 8.10 Sticky footer actions

Context-sensitive primary action that always shows the *next* step:

| State | Primary action | Secondary |
|---|---|---|
| Written, unscanned | Scan locally | — |
| Scanned | Build sanitized payload | Review findings |
| Payload ready | Approve | Review payload |
| Approved | Run cloud analysis | Revoke |
| Result shown | Run another task | Open Inspector |

## 8.11 The signature moment: invalidation

When the user edits the document (or toggles a redaction) after approval:

1. The editor change commits; revision increments.
2. The Approval card plays the *invalidated* animation (red flash + shake, 320 ms).
3. The Data strip switches to "Approval revoked: the document changed. Nothing was sent."
4. A toast appears with an **Undo edit** action (restores previous text/revision if within 10 s; restoring does **not** restore approval).
5. The Stepper steps 3–5 revert to `todo`.
6. Audit logs `approval_revoked` with `reason=edited`.

Make this visually unmistakable, because it is the clearest demonstration of "fail closed".

---

# 9. OTHER SCREENS

## 9.1 Inspector (`/app/inspector`)

Purpose: prove, per run, **where inference really happened**.

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Inference Inspector                                                          [Filters ▾]     │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│  Runs by observed source          Median latency            Blocked transmissions            │
│  ON_DEVICE ███████ 7              On device  1.2 s          3                               │
│  IN_CLOUD  ████ 4                 In cloud   2.9 s                                           │
│  UNKNOWN   ▌ 0                                                                               │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ Time     Task            Requested mode     Observed          Model        Latency  Status   │
│ 14:02:11 cloud_analysis  only_in_cloud      ☁ In the cloud    <cloud id>   2.8 s    ✓        │
│ 14:01:40 local_scan_...  only_on_device     ▣ On this device  Nano         1.1 s    ✓        │
│ 13:58:02 cloud_analysis  only_in_cloud      — blocked: approval_expired                      │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

Details:

- Summary cards: runs by observed source (horizontal bars with counts), median latency by source, blocked count, untrusted count.
- Table columns: Time · Task · Requested mode · **Observed source** (badge) · Model · Latency · Status. Requested vs observed mismatch (e.g. `prefer_on_device` → `IN_CLOUD`) gets a small "fell back" tag with tooltip.
- Row click → right **Drawer**:
  - Run id (short, copy), approval id (short), payload hash (short, copy full).
  - Input chars, output chars, status, error code (+ friendly copy).
  - **"Why this source?"** text produced by policy code (not the model): e.g. "Mode *only_in_cloud* was requested. Policy allowed it because the payload was approved. The SDK reported the cloud."
  - Timeline: requested → policy allowed → SDK called → observed → recorded.
- Filters: source, status, task, date.
- No raw text anywhere on this page (assert in tests).
- Empty state: "No runs yet. Run a scan or an analysis to see where inference happens."

## 9.2 Playground (`/app/playground`)

Purpose: judge-friendly side-by-side demonstration of the four hybrid modes on **non-confidential** text.

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Hybrid Playground                                                                            │
│ ⚠ Some modes may send text to the cloud. Use only text that is not confidential.             │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ Prompt  ┌────────────────────────────────────────────────────────────────────────────────┐   │
│         │ Summarize this paragraph in two sentences: ...                                 │   │
│         └────────────────────────────────────────────────────────────────────────────────┘   │
│ ☑ This text is not confidential        Scan: ✓ no sensitive items found                      │
│                                                                                              │
│ [Only on device] [Prefer device] [Prefer cloud] [Only in cloud]       [ Run all four ▶ ]     │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│  Mode              Observed        Latency   Output                                          │
│  only_on_device    ▣ This device   1.1 s     "…"                                              │
│  prefer_on_device  ▣ This device   1.2 s     "…"                                              │
│  prefer_in_cloud   ☁ Cloud         2.7 s     "…"                                              │
│  only_in_cloud     ☁ Cloud         2.8 s     "…"                                              │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

- Required checkbox plus a **live deterministic scan**: any high/critical finding disables all modes except `only_on_device`, with an explanation.
- "Run all four" executes sequentially, updating each row as it completes.
- A short "Try a prompt" menu with 3 canned non-sensitive prompts.
- If local AI is unavailable: `only_on_device` row shows "Blocked: local model not available" and `prefer_on_device` shows "Fell back to the cloud" (observed). This is a *feature*: it demonstrates real hybrid behavior.
- Each result links to its Inspector entry.

## 9.3 Audit (`/app/audit`)

- Timeline (grouped by day) with icon per kind, summary text, and relative time (absolute on hover).
- Filters: kind multi-select, date range, document.
- **Export** (JSON and CSV) of metadata only. Export dialog repeats: "Contains metadata only. No document text."
- **Clear all local data**: danger button → blocking dialog requiring typing `DELETE`. After clearing, the page shows a single "Data cleared" event.
- Banner: "This log contains metadata only."

## 9.4 Overview (`/app/overview`)

Stat cards (2×3 grid): Documents · Local runs · Cloud runs · **Blocked transmissions** (emphasized) · Observed modes (chips with counts) · Median latency (local vs cloud).
"Recent activity" (last 8 audit events).
Quick actions: New document · Load sample · Open Playground.
If no data yet: friendly empty state with the three quick actions.

## 9.5 Benchmark (`/app/benchmark`)

Sections:

1. **Detector accuracy** table (precision, recall, F1 by entity type; span-exact and overlap). Cells below target are `warn`-tinted with a footnote link to the failure analysis.
2. **Leak rate** headline card: "{x}% of ground-truth sensitive values appeared in sanitized payloads" with methodology link.
3. **Latency** bar chart: local vs cloud (median, p95) from the latency study, plus the user's own runs overlay.
4. **Failure cases**: 5–10 cards, each with: input snippet (synthetic), expected vs found, why it failed, mitigation. Title: "Where ShieldDesk misses".
5. **Methodology**: corpus size, seeds, commands to reproduce.

Charts are simple inline SVG (no heavy chart library). Provide a table alternative for every chart (accessibility).

## 9.6 Settings (`/app/settings`)

Sections (anchored, sticky sub-nav):

1. **Capability**: browser, local model state, cloud reachability, App Check status (token acquired yes/no; never show the token), auth state. Buttons: Re-check, Prepare local model. Honest notes list (from `CapabilityReport.details`).
2. **Model center**: shows the configured cloud model id (from Remote Config), local model label, last Remote Config fetch time and source (`remote` or `defaults`). Read-only.
3. **Privacy**: approval TTL (read-only value from config), "Remember placeholder mapping on this device" switch (default off) with explanation, **Custom terms** editor (add/remove words; stored locally).
4. **Appearance**: theme (System/Dark/Light), reduce motion override, text size (100/110/125%).
5. **Account**: anonymous status; optional "Sign in with Google" if implemented; sign-out clears local keys on request.
6. **Storage**: counts per store (documents, findings, runs, audit), approximate size, **Clear all data**.
7. **Demo Mode**: switch + explanation: "Uses scripted outputs for sample documents. Always labeled. Real inference is used when this is off."
8. **About**: version, commit hash, license (Apache-2.0), repo link, privacy statement.

## 9.7 404 and error boundary

- 404: "We couldn't find that page." + link to Overview.
- Error boundary: "Something broke in the interface. Your documents are still stored on this device." + **Reload**. Never display stack traces or raw error messages (may contain text). Log only an error code.

---

# 10. STATE MACHINES AND FLOWS

## 10.1 Workspace flow (document-level)

```
 EMPTY ──paste/import/sample──▶ WRITTEN ──scan──▶ SCANNING ──done──▶ SCANNED
   ▲                              ▲  ▲                                 │ │
   │                              │  └──────────edit (rev++)───────────┘ │
   │                              │                                      │ build
   │                              │                                      ▼
   │                              └────────────edit (rev++)──────── PAYLOAD_READY
   │                                                                     │ approve
   │                                      expire/revoke/edit             ▼
   │                                  ┌────────────────────────────── APPROVED
   │                                  ▼                                   │ run
   │                             PAYLOAD_READY ◀────────used──────────── RUNNING ──▶ RESULT
   │                                                                      │
   └───────────────────────── delete ◀─────────────────────────────── FAILED / BLOCKED / UNTRUSTED
```

Transitions that **invalidate approval**: edit text, toggle any redaction, rebuild payload, expiry, revoke, use.

## 10.2 Local model lifecycle (capability)

`unknown → (probe) → available | downloadable | unavailable`
`downloadable → (prepare) → downloading → available | unavailable`
Re-probe on window focus and after download.

## 10.3 Run lifecycle (UI statuses)

`idle → validating → policy_ok → calling → observing → recorded (succeeded | untrusted | failed)`
`idle → validating → blocked (reason)`

Each status maps to an inspector timeline step and a live-region message.

## 10.4 Approval countdown

- Source of truth: `expiresAt` timestamp, compared against an injected clock.
- UI ticks every 1 s; also re-evaluates on `visibilitychange` (tabs may throttle timers).
- At T-60 s: card turns `warn`, announces "Approval expires in one minute" (polite).
- At expiry: transitions to `expired`, Run disabled, audit `approval_expired` once.

---

# 11. MICROCOPY CATALOG

Strings live in `src/copy/en.ts` as a typed object; components import keys. (No i18n framework needed for the hackathon; the file keeps copy consistent and testable.)

## 11.1 Status and strip

| Key | Text |
|---|---|
| `strip.idle` | Raw text stays on this device. The cloud only receives text you approve. |
| `strip.payloadReady` | Nothing has been sent. Review the payload, then approve. |
| `strip.approved` | Approved payload ready. Expires in {time}. |
| `strip.running.cloud` | Sending the approved payload to the cloud… |
| `strip.running.local` | Running on this device. No network used. |
| `strip.blocked` | Blocked: {reason}. Nothing was sent. |
| `strip.offline` | Offline. Cloud actions are paused; local features still work. |

## 11.2 Buttons

`Scan locally` · `Build sanitized payload` · `Approve` · `Run cloud analysis` · `Revoke approval` · `Re-approve` · `Prepare local model` · `Load sample` · `Clear all data` · `Copy payload` · `Run all four`

## 11.3 Errors (map 1:1 to `ErrorCodes`)

| Code | Text | Action |
|---|---|---|
| `local_model_not_available` | The local model isn't available in this browser yet. Rules-based scanning still works. | Open setup |
| `local_model_downloading` | The local model is still downloading. | View progress |
| `app_check_failed` | We couldn't verify this app with App Check, so cloud features are off. | Re-check |
| `approval_expired` | The approval expired. Review and approve again. | Re-approve |
| `approval_used` | This approval was already used. Approve again to run again. | Approve |
| `approval_revoked` | The approval was revoked after an edit. | Approve |
| `approval_revision_mismatch` | The document changed after approval. | Rebuild payload |
| `approval_hash_mismatch` | The payload changed after approval. Nothing was sent. | Rebuild payload |
| `cloud_requires_approved_payload` | Cloud analysis needs an approved sanitized payload. | Go to Approval |
| `prefer_modes_can_leave_device` | This mode may send text to the cloud. Use sanitized or non-confidential text. | Use Only on device |
| `unverified_source` | We couldn't verify where this ran, so the output was discarded. | Try again |
| `quota` | The service is busy. Try again in a moment. | Retry |
| `timeout` | The request took too long. Nothing further was sent. | Retry |
| `offline` | You appear to be offline. | — |
| `unknown` | Something went wrong. Your document is safe on this device. | Retry |

## 11.4 Tooltips

- Revision badge: "Any edit increments the revision and invalidates scans and approvals."
- Lock icon: "Secrets are locked. You can override, but it's unsafe."
- Observed badge: "Observed from the SDK response, not assumed."
- Hash: "A fingerprint of exactly what will be sent."
- Single use: "Each approval works once. Approve again to run again."

## 11.5 Empty states

- Workspace: "Paste or drop text. Nothing leaves your device until you approve it."
- Findings: "No scan yet. Scan locally to find sensitive items."
- Inspector: "No runs yet."
- Audit: "No activity yet."
- Benchmark failure cases (if file missing): "Benchmark results haven't been generated. Run `npm run bench`."

---

# 12. INTERACTION DETAILS

## 12.1 Keyboard shortcuts

| Shortcut | Action | Scope |
|---|---|---|
| `Ctrl/Cmd + Enter` | Primary action for current step (Scan, Build, Approve, Run) | Workspace |
| `Ctrl/Cmd + Shift + R` | Redact selected text | Editor |
| `Ctrl/Cmd + K` | Command palette (optional) | Global |
| `g` then `w/i/a/s` | Go to Workspace/Inspector/Audit/Settings | Global |
| `?` | Show shortcut help | Global |
| `Esc` | Close dialog/drawer/popover | Global |

Shortcuts are disabled while typing in inputs, except those with modifiers.

## 12.2 Focus management

- After scan: focus Findings tab heading.
- After building payload: focus Payload tab heading.
- After approval: focus the Run button.
- After run: focus Result heading; announce completion.
- After dialog close: return focus to the trigger.
- Visible 2px focus ring using `--focus`; never remove outlines.

## 12.3 Paste behavior

- Paste in empty workspace creates a new document titled from the first non-empty line (max 48 chars), `origin='paste'`.
- Paste into an existing document edits it (revision++).
- Large paste (>100k chars): warn and offer to scan only the first 100k; do not silently truncate.

## 12.4 Drag and drop

- Accept `text/plain` and `.md` only. Read via `FileReader` locally. Never upload.
- Show a clear drop overlay; announce "Drop file to import".

## 12.5 Selection to finding

- Select text → floating mini toolbar (anchor above selection): **Redact** · **Mark as not sensitive** (only for rule-suggested items that overlap).
- Created finding has `source='user'`, `redact=true`, `locked=false`.

## 12.6 Confirmations (when to ask)

Always confirm: delete document, clear all data, un-redact a locked finding, un-redact a critical finding (inline confirm), re-identify toggle first use (one-time explainer).
Never confirm: scanning, building payload, toggling non-critical redactions.

---

# 13. ACCESSIBILITY SPECIFICATION

Target: **WCAG 2.2 AA**, with AAA contrast for body text.

## 13.1 Structure

- Landmarks: `header`, `nav` (sidebar), `main`, `aside` (right panel on Workspace), `footer`.
- One `h1` per page. Cards use `h2/h3`.
- Skip link: "Skip to main content" as the first focusable element.

## 13.2 The highlight overlay

- The overlay is `aria-hidden`. Screen reader users use the **Findings list**, which is complete and equivalent.
- Each finding row has an accessible name: "{type}, {severity}, {source}, redacted: {yes/no}, value starts with {first 2 chars}".
- "Go to in document" button on each row moves the textarea selection to the span and announces "Selected characters {start} to {end}".

## 13.3 Live regions

| Event | Politeness | Message |
|---|---|---|
| Scan complete | polite | "Scan complete. {n} findings, {c} critical." |
| Payload built | polite | "Payload ready. {r} redactions." |
| Approval created | polite | "Approved. Expires in {time}." |
| Approval expiring (T-60s) | polite | "Approval expires in one minute." |
| Approval expired/revoked/invalidated | assertive | "Approval {reason}. Nothing was sent." |
| Run complete | polite | "Analysis complete. Ran {source}." |
| Run blocked/failed/untrusted | assertive | "{Error copy}" |
| Local model progress | polite (milestones only) | "Local model {n} percent." |

## 13.4 Color and contrast

- Test every semantic pair in both themes with an automated contrast check in CI (script reads tokens and asserts ratios).
- Severity is never color-only: icon + word ("Critical", "High", "Medium", "Low").

## 13.5 Forms and inputs

- Every input has a visible label (or `aria-label` for icon inputs).
- Error messages are associated via `aria-describedby`.
- The "not confidential" checkbox in Playground is required and announces its effect.

## 13.6 Motion and timing

- No auto-advancing content.
- Approval expiry is a security feature, not a UX time limit trap: the user can always re-approve in one click; announce expiry clearly. Provide a longer TTL via config if needed for accessibility.

## 13.7 Testing

- `axe-core` via Playwright on each route: zero critical/serious violations.
- Manual: keyboard-only run of the full happy path; NVDA/VoiceOver spot check on Findings, Approval, and Inspector.
- Zoom to 200% and 400%: no loss of content or function.

---

# 14. RESPONSIVE BEHAVIOR AND UNSUPPORTED BROWSERS

## 14.1 Responsive rules

| Width | Workspace layout | Sidebar | Notes |
|---|---|---|---|
| ≥1280 | 2 columns (58/42) | expanded | default design |
| 1024–1279 | 2 columns (60/40) | expanded | tab labels may truncate |
| 768–1023 | stacked: editor above, tabs below | icons only | sticky footer action |
| <768 | tabs: *Document* / *Review* (Findings, Payload, Approval, Result) | bottom nav (5 items) | local AI likely unavailable; banner explains |

Rules:

- No horizontal page scroll at 390 px. Wide content (tables, payload) scrolls inside its container.
- Touch targets ≥ 44 px on touch devices.
- The sticky footer primary action never overlaps content (add bottom padding equal to its height).

## 14.2 Unsupported or partial support

| Situation | Behavior |
|---|---|
| Browser without on-device model support | Local AI pill shows `unavailable`; scan runs rules-only; Playground demonstrates fallback honestly. |
| Chrome but model not downloaded | `downloadable` state with **Prepare local model**. |
| No IndexedDB (private mode restrictions) | Blocking banner: "Your browser can't store documents locally. ShieldDesk needs local storage to keep raw text off the cloud." Offer in-memory mode (labeled "Not saved"). |
| JS disabled | `<noscript>` message. |
| Very small screens | Usable but degraded; banner suggests desktop Chrome for local analysis. |

---

# 15. PRESENTATION / JUDGE MODE

Judges watch short videos and click for 1–3 minutes. Make that efficient.

## 15.1 Judge mode (toggle in Help menu or `?judge=1`)

- Enlarges base font by 10% and increases contrast slightly.
- Hides secondary chrome (sidebar collapses, help links hidden).
- Shows a floating **Guided demo** panel with 6 numbered steps (checkable) that mirrors the README "How to test":
  1. Load sample → 2. Scan locally → 3. Review findings → 4. Approve → 5. Run cloud analysis → 6. Open Inspector.
- Each step has a **Do it for me** button that performs the safe action (never approves or sends without the user clicking Approve/Run themselves; those steps highlight the button instead).
- Judge mode never alters behavior or invariants; it is presentation only.

## 15.2 Recording mode (for the video)

- Optional `?record=1`: hides the dev-only debug footer, forces dark theme and 125% zoom hint, disables toasts that are not demo-relevant.
- Timer overlay (optional) showing elapsed time to keep the video under 3 minutes (never included in the final deliverable unless desired).

## 15.3 Demo Mode UX

- Switch in Topbar. When on, a thin `sim` banner under the Topbar: "Demo Mode: outputs are scripted for the sample documents."
- Outputs carry `DemoBadge` and the `SIMULATED` inference badge.
- Never available as the default for real documents; applies only to the three sample docs.

---

# 16. TEST IDS AND VISUAL QA

## 16.1 `data-testid` catalog (stable, used by Playwright)

| Area | IDs |
|---|---|
| Shell | `topbar`, `sidebar`, `data-strip`, `pill-local-ai`, `pill-cloud`, `pill-appcheck`, `demo-toggle`, `theme-toggle` |
| Landing | `cta-open-app`, `cta-try-sample` |
| Workspace | `doc-title`, `doc-revision`, `doc-editor`, `btn-scan`, `btn-build-payload`, `btn-approve`, `btn-run-cloud`, `btn-revoke`, `stepper`, `step-write`, `step-scan`, `step-review`, `step-approve`, `step-analyze` |
| Findings | `tab-findings`, `finding-row-{id}`, `finding-toggle-{id}`, `finding-lock-{id}`, `btn-redact-all-high`, `scan-summary` |
| Payload | `tab-payload`, `payload-preview`, `payload-hash`, `payload-stats`, `banner-critical-exposed`, `banner-stale`, `banner-over-cap` |
| Approval | `tab-approval`, `approval-card`, `approval-state`, `approval-countdown`, `task-selector` |
| Result | `tab-result`, `result-body`, `result-badge`, `toggle-reidentify`, `banner-untrusted` |
| Inspector | `inspector-table`, `inspector-row-{runId}`, `inspector-drawer`, `stat-source-on-device`, `stat-source-in-cloud`, `stat-blocked` |
| Playground | `pg-input`, `pg-confirm-nonconfidential`, `pg-run-{mode}`, `pg-run-all`, `pg-result-{mode}` |
| Audit | `audit-timeline`, `audit-export`, `audit-clear`, `audit-clear-confirm-input` |
| Settings | `settings-capability`, `settings-recheck`, `settings-prepare-local`, `settings-clear-data` |

## 16.2 Visual QA checklist (run before screenshots and video)

- [ ] Dark and light themes: no unreadable text, no clipped badges.
- [ ] Amharic or other non-Latin sample text renders (fonts have fallbacks); long words wrap.
- [ ] Highlights align exactly with text at 100%, 110%, 125% zoom.
- [ ] Editor scroll sync is smooth with 20k+ chars.
- [ ] All semantic badges have icon + text.
- [ ] No layout shift when findings load.
- [ ] Focus rings visible on every interactive element.
- [ ] Tooltips don't cover critical controls and are dismissible with Esc.
- [ ] Empty, loading, error states exist for every route.
- [ ] 390 px width: no horizontal scroll.
- [ ] Skeletons match final layout dimensions.
- [ ] Strip text never truncates with ellipsis on desktop.

## 16.3 Screenshot list for the README and Devpost

1. Landing (dark).
2. Workspace with findings highlighted.
3. Payload tab with placeholders and hash.
4. Approval card with countdown.
5. Result with `IN_CLOUD` verified badge.
6. Inspector with mixed `ON_DEVICE`/`IN_CLOUD` rows.
7. Playground "Run all four" with a fallback row.
8. Benchmark failure cases.
9. Settings capability.
10. Light theme variant of Workspace.

---

# 17. IMPLEMENTATION SNIPPETS

## 17.1 Tailwind v4 theme wiring

```css
/* index.css */
@import "tailwindcss";

@theme {
  --font-sans: "Inter Variable", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
  --color-bg: var(--bg);
  --color-panel: var(--bg-elev-1);
  --color-border: var(--border);
  --color-text: var(--text);
  --color-muted: var(--text-muted);
  --color-accent: var(--accent);
  --color-local: var(--local);
  --color-cloud: var(--cloud);
  --color-warn: var(--warn);
  --color-danger: var(--danger);
}

html { color-scheme: dark light; }
body { background: var(--bg); color: var(--text); font-family: var(--font-sans); }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
```

## 17.2 Highlight overlay alignment

```tsx
// DocumentEditor.tsx (essentials)
const shared = 'font-mono text-[14px] leading-6 p-4 whitespace-pre-wrap break-words';

export function DocumentEditor({ text, findings, onChange }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);

  const onScroll = () => {
    if (mirrorRef.current && ref.current) {
      mirrorRef.current.scrollTop = ref.current.scrollTop;
      mirrorRef.current.scrollLeft = ref.current.scrollLeft;
    }
  };

  return (
    <div className="relative h-[60vh] rounded-lg border border-[var(--border)] bg-[var(--bg-elev-1)]">
      <div ref={mirrorRef} aria-hidden="true" className={`${shared} pointer-events-none absolute inset-0 overflow-auto text-transparent`}>
        {renderSegments(text, findings)}
      </div>
      <textarea
        ref={ref}
        data-testid="doc-editor"
        aria-label="Document text"
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        value={text}
        onChange={e => onChange(e.target.value)}
        onScroll={onScroll}
        className={`${shared} absolute inset-0 h-full w-full resize-none overflow-auto bg-transparent text-[var(--text)] outline-none`}
      />
    </div>
  );
}
```

Alignment rules: identical font family/size/line-height/padding/letter-spacing/tab-size on both layers; both `white-space: pre-wrap; word-break: break-word`; both have the same scrollbar gutter (`scrollbar-gutter: stable`); the mirror is `overflow:auto` (not hidden) so scroll sync works with wheel and keyboard.

## 17.3 Approval countdown hook (clock-injected)

```ts
export function useCountdown(expiresAt: number | undefined, clock: Clock = systemClock) {
  const [now, setNow] = useState(clock.now());
  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => setNow(clock.now());
    const id = setInterval(tick, 1000);
    const onVis = () => tick();
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [expiresAt, clock]);
  const remaining = expiresAt ? Math.max(0, expiresAt - now) : 0;
  return { remaining, expired: !!expiresAt && remaining === 0 };
}
```

## 17.4 Live region helper

```tsx
export function useAnnouncer() {
  const polite = useRef<HTMLDivElement>(null);
  const assertive = useRef<HTMLDivElement>(null);
  const say = (msg: string, level: 'polite' | 'assertive' = 'polite') => {
    const el = (level === 'polite' ? polite : assertive).current;
    if (!el) return;
    el.textContent = '';
    requestAnimationFrame(() => { el.textContent = msg; }); // retrigger announcement
  };
  return { say, polite, assertive };
}
// Render once in AppShell:
// <div ref={polite} aria-live="polite" className="sr-only" />
// <div ref={assertive} aria-live="assertive" className="sr-only" />
```

## 17.5 Safe markdown rendering of model output

```ts
import DOMPurify from 'dompurify';
import { marked } from 'marked';

export function renderModelMarkdown(md: string): string {
  const html = marked.parse(md, { async: false, breaks: true }) as string;
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, FORBID_TAGS: ['style', 'iframe', 'img'], FORBID_ATTR: ['style'] });
}
// Use through a single <SafeHtml html={...} /> component (the only place dangerouslySetInnerHTML is allowed).
```

Placeholders (`[EMAIL_1]`) are converted to chips **after** sanitization by wrapping matches in a `<span class="chip">` via a DOM walk, not string replace on unsanitized HTML.

---

# 18. DESIGN REVIEW CHECKLIST (maps to the "Design" criterion)

Ask these before submitting. Each "no" is a bug.

**Completeness and coherence**

- [ ] Can a stranger complete Write → Analyze without instructions?
- [ ] Does every screen use the same visual language and the same words for the same things?
- [ ] Is there any dead UI (buttons that do nothing, tabs with no content)?
- [ ] Do loading, empty, error, and offline states exist everywhere?

**Hybrid inference is visible**

- [ ] Is the *observed* source shown for every run (Workspace Result, Inspector, Playground)?
- [ ] Does Playground show a real fallback (when local isn't available) rather than hiding it?
- [ ] Are blocked transmissions counted and visible?

**Trust**

- [ ] Does the Data strip tell the truth in every state?
- [ ] Is the payload preview byte-accurate to what is sent (hash matches)?
- [ ] Does the invalidation moment clearly communicate "fail closed"?

**Polish**

- [ ] Typography scale consistent; no orphaned font sizes.
- [ ] Spacing on the 4px grid.
- [ ] Icons consistent in stroke and size.
- [ ] Dark and light themes both screenshot-ready.
- [ ] No console errors in the happy path.

**Accessibility**

- [ ] Keyboard-only happy path works.
- [ ] axe: no critical/serious issues.
- [ ] Reduced motion respected.

**Impact story**

- [ ] The Landing and Overview make the paralegal use case obvious in 10 seconds.
- [ ] The Benchmark page shows misses, not just wins.

---

*End of UI.md. When this conflicts with `AGENTS.md` invariants, the invariants win.*
