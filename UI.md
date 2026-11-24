# ShieldDesk — UI.md

## Design direction
A calm professional security workspace, not a generic chatbot. Use slate surfaces, restrained teal accents for verified local execution, blue for cloud, amber for warnings and red for blocked operations. Never communicate state through color alone. Inter or system sans, monospace for hashes and payload previews. 8px spacing grid, 12px card radius, clear focus rings, WCAG AA contrast. Light and dark themes.

## Navigation and responsive shell
Desktop: 240px sidebar, flexible main area, optional 320px inspector. Mobile: top bar and bottom navigation for Workspace, Audit, Settings; inspector becomes a sheet. Sidebar links: Overview, Workspace, Privacy Firewall, Inference Inspector, Audit, Settings. Show connectivity and local capability separately in header. Do not equate online with cloud execution.

## Routes
| Route | Purpose | Key interactions |
|---|---|---|
| / | Landing | Explain local vs cloud, open synthetic demo |
| /app | Overview | Recent local documents, measured usage, start analysis |
| /app/workspace | Document library | Create, import, rename, delete local documents |
| /app/workspace/[id] | Analysis studio | Edit, detect, review, approve, analyze |
| /app/privacy | Privacy firewall | Review rules and detection limitations |
| /app/inspector | Inference inspector | Filter actual runs, inspect status and timing |
| /app/settings | Settings | Capability check, retention, sync opt-in, account |

## Analysis studio
Desktop layout: document editor left, findings and sanitized preview center, inference inspector right. On mobile use tabs Original, Review, Result. Sticky bottom action area with contextual next step. Original panel displays a persistent Local document label. Support paste and .txt import first; PDF text extraction is optional and must happen locally. Do not silently upload files or accept unsupported formats.

### Workflow
1. Import or paste text. Show file size, local storage notice, and synthetic sample option.
2. Select task: summarize, extract action items, identify risks, ask a question.
3. Run deterministic local scan; optionally enrich findings using verified local-only model execution.
4. Highlight detected spans with type, confidence if meaningful, and replacement token. Allow add/remove/edit findings, with warnings for removed protections.
5. Show exact outbound application payload including task instructions and user question. Never claim this includes all SDK transport metadata.
6. User explicitly approves this payload. Any change invalidates approval.
7. Run approved hybrid inference. Display pending, local, cloud, unknown, failed or blocked based on verified observations.
8. Render result with copy/export controls, limitations, and audit entry. Keep output local by default.

## Components
| Component | Contract |
|---|---|
| CapabilityBadge | supported, unavailable, checking, unknown |
| ConnectivityBadge | online, offline, uncertain |
| DocumentEditor | local text, revision, autosave status |
| FindingList | spans, category, replacement, review state |
| PayloadPreview | immutable exact approved application payload |
| ApprovalDialog | destination, risk warning, payload hash, confirm/cancel |
| InferenceTimeline | requested mode, observed mode, duration, outcome |
| ResultPanel | sanitized response, copy, export, retry |
| AuditTable | metadata only, filter and delete |
| MetricCard | measured count or unavailable, never invented savings |

## Dashboard
Show local documents, completed runs, blocked transmissions, observed local/cloud/unknown counts and median latency by observed mode. Empty state: start synthetic demo. No fabricated graphs. No cloud savings estimate unless clearly labeled with assumptions and measured inputs.

## States and microcopy
- Unsupported local model: “Local AI is unavailable on this device. Basic redaction still works locally.”
- Offline: “Cloud analysis is unavailable. Your document stays on this device.”
- Unknown mode: “The SDK did not report where this request ran.”
- Approval: “Review the exact text before allowing cloud processing. Automated redaction may miss sensitive details.”
- Blocked: “This request was not sent because privacy requirements were not met.”
- Error: preserve draft, provide retry only after revalidating approval.

## Accessibility and polish
Semantic headings, labeled fields, live status regions, reduced motion, keyboard navigation, dialog focus trap, 44px touch targets, no horizontal overflow at 360px. Findings must be navigable without color. Provide loading skeletons, empty states and error recovery. Test 360, 768, 1280 and 1440px viewports.

## Demo storyboard
0:00–0:25 problem and synthetic confidential document. 0:25–1:05 local scan and offline local inference on supported hardware. 1:05–1:45 review and approve sanitized payload. 1:45–2:20 cloud-capable hybrid analysis and actual inspector evidence. 2:20–2:50 audit and value proposition. Record actual behavior, not simulated badges.