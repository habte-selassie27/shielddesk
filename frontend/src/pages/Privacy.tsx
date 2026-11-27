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
import { EventAuditStore } from "@/src/features/audit";
import { probeCapability } from "@/src/inference/capability";
import { detectWithLocalModel } from "@/src/inference/local";
import { scanText, applyRedactions, redactionStats, residualFindings } from "@/src/privacy/scanner";
import { compileCustomRule, type Detector } from "@/src/privacy/detectors";
import { setReplacement } from "@/src/privacy/anonymization";
import { policyFromPreset, evaluateCloudGate } from "@/src/privacy/policy";
import { buildPayload, composePrompt, hashPayload } from "@/src/domain/payload";
import { CATEGORY_META } from "@/src/privacy/categories";
import { POLICIES, decidePolicy, policyLabel, allowedModes, type PrivacyPolicy } from "@/src/features/requestPipeline";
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
  const [presetId, setPresetId] = React.useState("balanced");
  const [customTerms, setCustomTerms] = React.useState("");
  const [customRulePattern, setCustomRulePattern] = React.useState("");
  const [ruleError, setRuleError] = React.useState<string | null>(null);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [editingIds, setEditingIds] = React.useState<string[]>([]);
  const [scanFailed, setScanFailed] = React.useState(false);
  const [lastScanned, setLastScanned] = React.useState<Finding[]>([]);
  const [unlockTarget, setUnlockTarget] = React.useState<Finding | null>(null);
  const [unlockText, setUnlockText] = React.useState("");

  const policyConfig = React.useMemo(() => {
    const base = policyFromPreset(presetId);
    const terms = customTerms.split("\n").map((t) => t.trim()).filter((t) => t.length >= 2);
    return { ...base, customTerms: terms.length > 0 ? terms : base.customTerms, updatedAt: 0 };
  }, [presetId, customTerms]);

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
    let detectors: Detector[] = [];
    try {
      setRuleError(null);
      if (customRulePattern.trim()) {
        detectors = [compileCustomRule({ id: "user-rule", pattern: customRulePattern })];
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "invalid pattern";
      setRuleError(message);
      setStatus(`Custom rule rejected: ${message}. No scan was run.`);
      return;
    }
    let found: Finding[];
    try {
      found = scanText(text, { customTerms: policyConfig.customTerms, detectors });
    } catch (error) {
      // Never report a failed detector run as a clean scan.
      setScanFailed(true);
      setScanned(false);
      setFindings([]);
      setSelectedIds([]);
      setStatus(`Scan failed: ${error instanceof Error ? error.message.slice(0, 120) : "detector error"}. Nothing was approved.`);
      return;
    }
    setScanFailed(false);
    setFindings(found);
    setLastScanned(found);
    setSelectedIds(found.map((f) => f.id));
    setEditingIds([]);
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
      setLastScanned(out.findings);
      setSelectedIds(out.findings.map((f) => f.id));
      setScanFailed(false);
      setScanned(true);
      setApproved(false);
      setPreview(null);
      setStatus(`Local AI reviewed ${out.inspectedChars} chars; suggestions were verified against the source. ${out.metrics.verified} accepted, ${out.metrics.discardedHallucinated} discarded.`);
    } catch {
      setStatus("On-device model is unavailable. Deterministic findings remain valid; nothing was sent.");
    }
  };

  const invalidate = () => { setApproved(false); setPreview(null); };

  const toggleFinding = (f: Finding) => {
    if (f.locked && f.accepted && f.unlocked !== true) {
      setUnlockTarget(f);
      setUnlockText("");
      return;
    }
    setFindings((prev) => prev.map((item) => item.id === f.id ? { ...item, accepted: !item.accepted } : item));
    invalidate();
  };

  const confirmUnlock = () => {
    if (unlockText !== "UNLOCK" || !unlockTarget) return;
    setFindings((prev) => prev.map((f) => f.id === unlockTarget.id ? { ...f, unlocked: true, accepted: false } : f));
    setUnlockTarget(null);
    setUnlockText("");
    invalidate();
    void EventAuditStore.append({
      type: "secret-unlock-confirmed",
      severity: "warning",
      message: "A locked secret was explicitly unlocked by the user.",
      documentId: docId,
      meta: { category: unlockTarget.category, confirmed: true },
    });
  };

  const approveSelected = () => {
    setFindings((prev) => prev.map((f) => selectedIds.includes(f.id) && !f.locked ? { ...f, accepted: true } : f));
    invalidate();
  };

  const rejectSelected = () => {
    const locked = findings.filter((f) => selectedIds.includes(f.id) && f.locked).length;
    if (locked > 0) {
      setStatus(`${locked} locked secret(s) cannot be rejected. Use the UNLOCK confirmation on each one.`);
    }
    setFindings((prev) => prev.map((f) => selectedIds.includes(f.id) && !f.locked ? { ...f, accepted: false } : f));
    invalidate();
  };

  const toggleEditing = () => {
    setEditingIds((prev) => prev.length > 0 ? [] : findings.filter((f) => f.accepted).map((f) => f.id));
  };

  const cancelReview = () => {
    setFindings(lastScanned);
    setSelectedIds(lastScanned.map((f) => f.id));
    setEditingIds([]);
    setUnlockTarget(null);
    setScanFailed(false);
    invalidate();
    setStatus("Review reset to the last successful local scan.");
  };

  const stats = redactionStats(findings);
  const { sanitized } = applyRedactions(text, findings);
  const decision = decidePolicy({
    policy,
    originalPresent: text.length > 0,
    sanitized: scanned && findings.some((f) => f.accepted),
    approved,
    findingsCount: findings.filter((f) => f.accepted === false).length,
  });

  const cloudGate = evaluateCloudGate({
    policy: policyConfig,
    findings: findings.map((f) => ({ category: f.category, accepted: f.accepted })),
    residual: scanned ? residualFindings(sanitized, { customTerms: policyConfig.customTerms }) : [],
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

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={scanFailed ? "red" : !decision.allow || !cloudGate.allowed ? "amber" : approved ? "green" : "slate"}>
          {scanFailed ? "FAILED" : !scanned ? "IDLE" : !decision.allow || !cloudGate.allowed ? "BLOCKED" : approved ? "APPROVED" : findings.length > 0 ? "FINDINGS DETECTED" : "AWAITING REVIEW"}
        </Badge>
        <span aria-live="polite" className="text-xs text-slate-500" role="status">{status}</span>
      </div>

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
          {scanFailed ? (
            <p className="mt-4 rounded-lg border border-red-300 p-2 text-sm text-red-700 dark:border-red-800 dark:text-red-300" role="alert">
              Scan failed. No findings are trusted and nothing was approved. Fix the rule or document and scan again.
            </p>
          ) : !scanned ? (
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
                  <Badge tone="slate">{f.validation ?? "not_applicable"}</Badge>
                  <span className="text-xs text-slate-500">confidence: {f.confidence} · {f.source} · span {f.start}–{f.end}</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{f.detectorId ?? "—"}</span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {f.value ? `${f.value.slice(0, 2)}••••${f.value.slice(-1)}` : "—"}
                  </span>
                  <label className="flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(f.id)}
                      onChange={(e) => setSelectedIds((prev) => e.target.checked ? [...prev, f.id] : prev.filter((id) => id !== f.id))}
                      aria-label={`Select ${CATEGORY_META[f.category]?.label ?? f.category} at ${f.start}`}
                    />
                    Select
                  </label>
                  <label className="ml-auto flex items-center gap-1 text-xs">
                    <input type="checkbox" checked={f.accepted} onChange={() => toggleFinding(f)} aria-label={`Redact ${CATEGORY_META[f.category]?.label ?? f.category}`} />
                    Redact{f.locked ? " 🔒" : ""}
                  </label>
                  {editingIds.includes(f.id) && (
                    <label className="w-full text-xs">
                      Replacement
                      <input
                        value={f.replacement}
                        onChange={(e) => {
                          const next = e.target.value;
                          setFindings((prev) => setReplacement(prev, [f.id],
                            next === "" ? { kind: "remove" } : { kind: "label", label: next }));
                          invalidate();
                        }}
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-600 dark:bg-slate-800"
                        aria-label={`Replacement for finding at ${f.start}`}
                      />
                    </label>
                  )}
                </li>
              ))}
            </ul>
          )}
          {scanned && findings.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={buildPreview}>Build sanitized preview</Button>
              <Button size="sm" variant="secondary" onClick={approveSelected} disabled={selectedIds.length === 0}>Approve selected</Button>
              <Button size="sm" variant="secondary" onClick={rejectSelected} disabled={selectedIds.length === 0}>Reject selected</Button>
              <Button size="sm" variant="secondary" onClick={toggleEditing}>
                {editingIds.length > 0 ? "Done editing" : "Edit sanitization"}
              </Button>
              <Button size="sm" variant="ghost" onClick={cancelReview}>Cancel</Button>
              <Button size="sm" variant="secondary" onClick={() => { setFindings((prev) => prev.map((f) => ({ ...f, accepted: true }))); invalidate(); }}>
                Redact all
              </Button>
              <span className="self-center text-xs text-slate-500">{selectedIds.length} selected · {stats.accepted} of {stats.total} redacted</span>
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
            <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
              <label htmlFor="policy-preset" className="block text-xs font-medium">Detection policy preset</label>
              <select
                id="policy-preset"
                value={presetId}
                onChange={(e) => { setPresetId(e.target.value); setApproved(false); }}
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-800"
              >
                <option value="balanced">Balanced</option>
                <option value="banking">Banking &amp; finance</option>
                <option value="healthcare">Healthcare (no cloud)</option>
                <option value="legal">Legal</option>
                <option value="software">Software development</option>
                <option value="custom">Custom</option>
              </select>
              <p className="text-xs text-slate-500">{policyConfig.description}</p>
              <p className="text-xs text-slate-500">
                Permitted modes: {allowedModes(policy).join(", ") || "none"}
              </p>
              <label htmlFor="custom-terms" className="block text-xs font-medium">Custom terms (one per line)</label>
              <textarea
                id="custom-terms"
                rows={2}
                value={customTerms}
                onChange={(e) => { setCustomTerms(e.target.value); setApproved(false); }}
                placeholder="Project Phoenix&#10;internal-only"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-800"
              />
              <label htmlFor="custom-rule" className="block text-xs font-medium">Custom regex recognizer</label>
              <input
                id="custom-rule"
                type="text"
                value={customRulePattern}
                onChange={(e) => { setCustomRulePattern(e.target.value); setRuleError(null); }}
                placeholder="ACME-\\d{4,6}"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-600 dark:bg-slate-800"
              />
              {ruleError && <p className="text-xs text-red-600 dark:text-red-300" role="alert">{ruleError}</p>}
              <p className="text-xs text-slate-500">Unsafe patterns (lookarounds, backreferences, nested quantifiers) are rejected before scanning.</p>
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
            <div className="mt-3 space-y-2">
              <Badge tone={decision.allow ? "green" : "amber"}>
                {decision.allow ? "Allowed" : "Blocked"}: {decision.reason}
              </Badge>
              <Badge tone={cloudGate.allowed ? "green" : "red"}>
                {cloudGate.allowed ? "Policy gate: pass" : `Policy gate: blocked — ${cloudGate.reasons.join(" ")}`}
              </Badge>
              <p className="text-xs text-slate-500">
                Status: {!scanned ? "Idle" : !decision.allow || !cloudGate.allowed ? "Blocked" : approved ? "Approved" : "Awaiting approval"}
              </p>
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} disabled={!decision.requiresApproval && !decision.allow} />
              Approve this exact sanitized payload
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => setApproved(true)} disabled={!decision.requiresApproval || !cloudGate.allowed}>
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

      {unlockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="unlock-title">
          <div className="w-full max-w-md rounded-xl bg-white p-4 dark:bg-slate-900">
            <h2 id="unlock-title" className="text-lg font-semibold">Unlock a locked secret</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This looks like a credential or financial identifier. Excluding it from redaction is unsafe. Type <strong>UNLOCK</strong> to continue; this is recorded in the privacy audit.
            </p>
            <input
              value={unlockText}
              onChange={(e) => setUnlockText(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
              aria-label="Type UNLOCK to confirm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setUnlockTarget(null)}>Cancel</Button>
              <Button variant="danger" onClick={confirmUnlock} disabled={unlockText !== "UNLOCK"}>Unlock</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
