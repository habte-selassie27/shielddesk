// src/pages/Privacy.tsx
"use client";
import * as React from "react";
import { Card } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { Badge } from "@/src/components/ui/primitives";
import { probeCapability } from "@/src/inference/capability";
import { detectWithLocalModel } from "@/src/inference/local";
import { makeDemoDocumentText } from "@/src/features/demo";
import type { Finding, CapabilityStatus } from "@/src/domain/types";

export default function Privacy() {
  const [findings, setFindings] = React.useState<Finding[]>([]);
  const [status, setStatus] = React.useState<string>("idle");
  const [capability, setCapability] = React.useState<CapabilityStatus>({ status: "checking" });

  React.useEffect(() => { probeCapability().then(setCapability); }, []);

  const runLocalDetection = async () => {
    setStatus("Running on-device detection...");
    try {
      const out = await detectWithLocalModel(makeDemoDocumentText(), findings);
      setFindings(out.findings);
      setStatus("Done. Review findings; none are applied unless you accept them.");
    } catch (e) {
      setStatus("Could not run local detection: " + (e instanceof Error ? e.message : "unknown"));
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Privacy Firewall</h1>
      <Card>
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-semibold">Detection rules</h2>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              {["Email", "Phone", "IBAN", "Card(Luhn)", "Custom identifiers", "Manual spans"].map((t) => (
                <Badge key={t} tone="slate">{t}</Badge>
              ))}
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Color-coded findings below.</p>
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-300" role="status">
              {capability.status === "supported"
                ? "On-device model is ready. The scan stays on this device."
                : `On-device scan is unavailable (${capability.status}). ${capability.message ?? "Rule-based detection in the Workspace still works."}`}
            </p>
          </div>
          <Button onClick={runLocalDetection} disabled={capability.status !== "supported"}>
            Run on-device scan (synthetic text)
          </Button>
        </div>
      </Card>

      {findings.length > 0 && (
        <Card>
          <h2 className="font-semibold">Findings ({findings.length})</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {findings.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-1 rounded border border-slate-200 p-2 dark:border-slate-700">
                <span><span className="font-mono">{f.category}</span> · {f.start}-{f.end}</span>
                <span className="text-xs text-slate-400">{f.source}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold">Limitations</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Names and contextual secrets require human review. Automated redaction may miss sensitive details. No guaranteed anonymization.
        </p>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Status: {status}</p>
      </Card>
    </div>
  );
}
