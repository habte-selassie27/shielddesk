// src/components/ui/DiagnosticsDrawer.tsx
// Non-blocking diagnostics drawer. Replaces the obstructive capability popup.
"use client";
import * as React from "react";
import { Card } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import type { CapabilityStatus } from "@/src/domain/types";
import { getAppCheckProbeError } from "@/src/inference/firebaseClient";

export function DiagnosticsDrawer({
  capability,
  open,
  onClose,
  onRecheck,
}: {
  capability: CapabilityStatus;
  open: boolean;
  onClose: () => void;
  onRecheck?: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true" aria-labelledby="diag-title">
      <div className="h-full w-full max-w-md overflow-auto bg-white p-5 shadow-xl dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 id="diag-title" className="text-lg font-semibold">Diagnostics</h2>
          <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
        </div>
        <div className="mt-4 space-y-3 text-sm">
          <Card>
            <h3 className="font-medium">Browser compatibility</h3>
            <p className="mt-1 text-slate-600 dark:text-slate-300">{capability.browserSupported ? "Supported" : "Unknown / not supported"}</p>
            <p className="text-xs text-slate-500">Prompt API present: {capability.apiPresent ? "yes" : "no"}</p>
          </Card>
          <Card>
            <h3 className="font-medium">On-device model</h3>
            <p className="mt-1 text-slate-600 dark:text-slate-300">Status: {capability.status}</p>
            <p className="text-xs text-slate-500">{capability.message}</p>
            {capability.status === "downloadable" && (
              <p className="mt-1 text-xs text-amber-600">Model download required. Use Settings → Prepare local model.</p>
            )}
          </Card>
          <Card>
            <h3 className="font-medium">Cloud connectivity</h3>
            <p className="mt-1 text-slate-600 dark:text-slate-300">{capability.cloud ?? "unknown"}</p>
          </Card>
          <Card>
            <h3 className="font-medium">App Check</h3>
            <p className="mt-1 text-slate-600 dark:text-slate-300">{capability.appCheck ?? "unknown"}</p>
            <p className="text-xs text-slate-500">Cloud runs fail closed without a valid token.</p>
            {getAppCheckProbeError() && (
              <p className="mt-1 break-words font-mono text-[11px] text-amber-700 dark:text-amber-300">
                Last probe error: {getAppCheckProbeError()}
              </p>
            )}
          </Card>
          <Card>
            <h3 className="font-medium">Build</h3>
            <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-300">{__BUILD_ID__}</p>
            <p className="text-xs text-slate-500">
              If a cloud error persists, compare this with the deployed build and reload the tab. An open tab keeps running the bundle it loaded.
            </p>
          </Card>
          <Card>
            <h3 className="font-medium">Last check</h3>
            <p className="mt-1 text-slate-600 dark:text-slate-300">{capability.checkedAt ? new Date(capability.checkedAt).toLocaleString() : "not yet"}</p>
          </Card>
          {onRecheck && (
            <Button size="sm" variant="secondary" onClick={onRecheck}>Re-check capability</Button>
          )}
          <p className="text-xs text-slate-500">
            On-device initialization requires a user gesture. The SDK enforces this requirement; ShieldDesk never auto-initializes on page load.
          </p>
        </div>
      </div>
    </div>
  );
}