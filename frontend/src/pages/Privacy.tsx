// src/pages/Privacy.tsx
// Privacy Decision Center: detect → analyse → redact → policy → transmission preview.
// Deterministic rules work without a downloaded model; local AI is an optional stage.

"use client";
import * as React from "react";
import { Link } from "react-router-dom";
import { ShieldAlert, ScanSearch, SlidersHorizontal, Send, LockKeyhole, Sparkles } from "lucide-react";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { PrivacyBeforeAfter } from "@/src/components/ui/PrivacyBeforeAfter";
import { DocumentStore, type StoredDocument } from "@/src/storage/indexeddb";
import { probeCapability } from "@/src/inference/capability";
import { detectWithLocalModel } from "@/src/inference/local";
import { scanText, applyRedactions, redactionStats } from "@/src/privacy/scanner";
import { buildPayload, composePrompt, hashPayload } from "@/src/domain/payload";
import { CATEGORY_META } from "@/src/privacy/categories";
import { POLICIES, decidePolicy, policyLabel, type PrivacyPolicy } from "@/src/features/requestPipeline";
import type { CapabilityStatus, Finding } from "@/src/domain/types";

export default function Privacy() {
  const [docs, setDocs] = React.useState<StoredDocument[]>([]);
  const [docId, setDocId] = React.useState("");
  const [findings, setFindings] = React.useState<Finding[]>([]);
  const [scanned, setScanned] = React.useState(false);
  const [status, setStatus] = React.useState("Ready. Deterministic scanning works without a downloaded model.");
  const [capability, setCapability] = React.useState<CapabilityStatus>({ status: "checking" });
  const [policy, setPolicy] = React.useState<PrivacyPolicy>("sanitized_hybrid");
  const [approved, setApproved] = React.useState(false);
  const [preview, setPreview] = React.useState<{ text: string; hash: string; chars: number } | null>(null);

  React.useEffect(() => {
    void DocumentStore.list().then((list) => {
      setDocs(list);
      setDocId((current) => current || list[0]?.id || "");
    });
    void probeCapability().then(setCapability);
  }, []);

  const doc = docs.find((d) => d.id === docId);
  const text = doc?.text ?? "";

  const runScan = () => {
    if (!text.trim()) { setStatus("Choose a document with text first."); return; }
    const found = scanText(text);
    setFindings(found);
    setScanned(true);
    setApproved(false);
    setPreview(null);
    setStatus(`Deterministic scan complete: ${found.length} finding(s) on this device.`);
  };

  const enhanceWithLocalAi = async () => {
    if (!text.trim()) return;
    setStatus("Running optional on-device contextual detection…");
    try {
      const out = await detectWithLocalModel(text, findings);
      setFindings(out.findings);
      setScanned(true);
      setApproved(false);
      setPreview(null);
      setStatus(`Local AI reviewed ${out.inspectedChars} chars; suggestions were verified against the source. ${out.metrics.verified} accepted, ${out.metrics.discardedHallucinated} discarded.`);
    } catch {
      setStatus("On-device model is unavailable. Deterministic findings remain valid; nothing was sent.");
    }
  };

  const toggleFinding = (f: Finding) => {
    setFindings((prev) => prev.map((item) => item.id === f.id ? { ...item, accepted: !item.accepted } : item));
    setApproved(false);
    setPreview(null);
  };

  const stats = redactionStats(findings);
  const { sanitized } = applyRedactions(text, findings);
  const decision = decidePolicy({
    policy,
    originalPresent: text.length > 0,
    sanitized: scanned && findings.some((f) => f.accepted),
    approved,
  });

  const buildPreview = async () => {
    if (!doc) return;
    const p = buildPayload("summarize", sanitized, undefined, "privacy-firewall");
    const hash = await hashPayload(p);
    setPreview({ text: composePrompt(p), hash, chars: sanitized.length });
    setApproved(false);
    setStatus("Transmission preview built from the real sanitized text.");
  };

  const severityCount = (s: "critical" | "high" | "medium" | "low") =>
    findings.filter((f) => f.severity === s).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Privacy Firewall</h1>
          <p className="mt-1 text-sm text-slate-500">Decide what may be processed or transmitted — before any AI request runs.</p>
        </div>
        <Badge tone="teal">Local policy enforcement</Badge>
      </div>

      <div aria-live="polite" className="text-xs text-slate-500" role="status">{status}</div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ScanSearch className="h-5 w-5 text-teal-600" aria-hidden="true" />
            <div>
              <h2 className="font-semibold">1 · Detection engine</h2>
              <p className="text-xs text-slate-500">Deterministic rules run immediately — no model download required.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={docId}
              onChange={(e) => { setDocId(e.target.value); setFindings([]); setScanned(false); setPreview(null); setApproved(false); }}
              aria-label="Document to scan"
              className="max-w-xs rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-800"
            >
              <option value="">Select a document…</option>
              {docs.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
            </select>
            <Button size="sm" onClick={runScan} disabled={!text}>Run local scan</Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void enhanceWithLocalAi()}
              disabled={capability.status !== "supported" || !text}
              title={capability.status !== "supported" ? `On-device model ${capability.status}` : "Optional contextual detection"}
            >
              <Sparkles className="h-4 w-4" /> Enhance with on-device AI
            </Button>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          On-device model: <strong>{capability.status}</strong> — optional contextual stage only. {capability.message ?? ""}
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {Object.values(CATEGORY_META).map((m) => (
            <Badge key={m.label} tone="slate">{m.label}</Badge>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-teal-600" aria-hidden="true" />
            <h2 className="font-semibold">2 · Risk analysis &amp; redaction studio</h2>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["critical", "high", "medium", "low"] as const).map((s) => (
              <div key={s} className="rounded-lg border border-slate-200 p-2 text-center dark:border-slate-700">
                <div className="text-xl font-bold">{severityCount(s)}</div>
                <div className="text-xs capitalize text-slate-500">{s}</div>
              </div>
            ))}
          </div>
          {!scanned ? (
            <p className="mt-4 text-sm text-slate-500">Run the local scan to see findings. Nothing is detected until then.</p>
          ) : findings.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No sensitive spans were found by the deterministic rules. This is not a guarantee — review the document yourself.</p>
          ) : (
            <ul className="mt-3 max-h-[420px] space-y-2 overflow-auto">
              {findings.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-700">
                  <Badge tone={f.severity === "critical" ? "red" : f.severity === "high" ? "amber" : "slate"}>
                    {CATEGORY_META[f.category]?.label ?? f.category}
                  </Badge>
                  <Badge tone="slate">{f.severity ?? "low"}</Badge>
                  <span className="text-xs text-slate-500">confidence: {f.confidence} · {f.source} · span {f.start}–{f.end}</span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {f.value ? `${f.value.slice(0, 2)}••••${f.value.slice(-1)}` : "—"}
                  </span>
                  <label className="ml-auto flex items-center gap-1 text-xs">
                    <input type="checkbox" checked={f.accepted} onChange={() => toggleFinding(f)} aria-label={`Redact ${CATEGORY_META[f.category]?.label ?? f.category}`} />
                    Redact
                  </label>
                </li>
              ))}
            </ul>
          )}
          {scanned && findings.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={buildPreview}>Build sanitized preview</Button>
              <Button size="sm" variant="secondary" onClick={() => setFindings((prev) => prev.map((f) => ({ ...f, accepted: true })))}>
                Redact all
              </Button>
              <span className="self-center text-xs text-slate-500">{stats.accepted} of {stats.total} selected</span>
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <div className="flex items-center gap-2">
              <LockKeyhole className="h-4 w-4 text-teal-600" aria-hidden="true" />
              <h2 className="font-semibold">3 · Privacy policy</h2>
            </div>
            <div className="mt-3 space-y-2">
              {POLICIES.map((p) => (
                <label key={p.id} className={`block cursor-pointer rounded-lg border p-2 text-sm ${policy === p.id ? "border-teal-500 bg-teal-50 dark:bg-teal-950/30" : "border-slate-200 dark:border-slate-700"}`}>
                  <span className="flex items-center gap-2">
                    <input type="radio" name="privacy-policy" checked={policy === p.id} onChange={() => { setPolicy(p.id); setApproved(false); }} />
                    <strong>{p.label}</strong>
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">{p.description}</span>
                </label>
              ))}
            </div>
          </Card>

          <Card>
            <div className="flex items-center gap-2">
              <Send className="h-4 w-4 text-teal-600" aria-hidden="true" />
              <h2 className="font-semibold">4 · Transmission control</h2>
            </div>
            <dl className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex justify-between"><dt>Policy</dt><dd>{policyLabel(policy)}</dd></div>
              <div className="flex justify-between"><dt>Original length</dt><dd>{text.length.toLocaleString()} chars</dd></div>
              <div className="flex justify-between"><dt>Sanitized length</dt><dd>{preview?.chars ?? (scanned ? sanitized.length.toLocaleString() : "—")} chars</dd></div>
              <div className="flex justify-between"><dt>Redactions</dt><dd>{stats.accepted}</dd></div>
              <div className="flex justify-between"><dt>Approval</dt><dd>{approved ? "Granted" : "Not granted"}</dd></div>
            </dl>
            <div className="mt-3">
              <Badge tone={decision.allow ? "green" : "amber"}>
                {decision.allow ? "Allowed" : "Blocked"}: {decision.reason}
              </Badge>
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} disabled={!decision.requiresApproval && !decision.allow} />
              Approve this exact sanitized payload
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => setApproved(true)} disabled={!decision.requiresApproval}>
                Grant approval
              </Button>
              {doc && <Link to={`/app/workspace/${doc.id}`}><Button size="sm">Open in Workspace to run</Button></Link>}
            </div>
            {preview && (
              <div className="mt-3">
                <PrivacyBeforeAfter
                  original={text}
                  sanitized={sanitized}
                  hash={preview.hash}
                  decision={decision.allow ? "Approved" : "Blocked"}
                />
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs text-slate-500">Exact outbound preview</summary>
                  <pre className="mt-1 max-h-40 overflow-auto rounded bg-slate-100 p-2 font-mono text-[11px] dark:bg-slate-800">{preview.text}</pre>
                </details>
              </div>
            )}
          </Card>
        </div>
      </div>

      <Card>
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-600" aria-hidden="true" />
          <h2 className="font-semibold">Limitations</h2>
        </div>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Detection uses deterministic rules plus optional verified local-AI suggestions. It can miss sensitive data and can flag harmless text.
          Nothing here guarantees anonymization or compliance. You review every redaction and approval.
        </p>
      </Card>
    </div>
  );
}
