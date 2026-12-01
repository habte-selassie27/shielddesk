// components/layout/AppShell.tsx
"use client";
import * as React from "react";
import { useLocation, Link } from "react-router-dom";
import { CapabilityBadge } from "@/src/components/ui/CapabilityBadge";
import { ConnectivityBadge } from "@/src/components/ui/ConnectivityBadge";
import { DataLocationStrip } from "@/src/components/ui/DataLocationStrip";
import { Badge } from "@/src/components/ui/primitives";
import { ThemeToggle } from "@/src/components/ui/ThemeToggle";
import { DiagnosticsDrawer } from "@/src/components/ui/DiagnosticsDrawer";
import { SettingsStore } from "@/src/storage/indexeddb";
import { isStaleBuild } from "@/src/lib/staleBuild";
import type { CapabilityStatus, ConnectivityStatus } from "@/src/domain/types";

/**
 * Poll the deployed entry bundle and report when this tab is behind.
 * An open tab keeps running the bundle it loaded; after a deploy it can keep
 * showing an error that was already fixed.
 */
function useStaleBuild(): boolean {
  const [stale, setStale] = React.useState(false);
  React.useEffect(() => {
    const current = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!current) return;
    let cancelled = false;
    const check = async () => {
      try {
        const res = await fetch("/", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        if (isStaleBuild(current, await res.text())) setStale(true);
      } catch {
        // Offline or blocked: never claim staleness without evidence.
      }
    };
    void check();
    const timer = window.setInterval(check, 5 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);
  return stale;
}

const NAV = [
  { href: "/app", label: "Overview" },
  { href: "/app/workspace", label: "Workspace" },
  { href: "/app/privacy", label: "Privacy Firewall" },
  { href: "/app/inspector", label: "Inference Inspector" },
  { href: "/app/playground", label: "Playground" },
  { href: "/app/audit", label: "Audit" },
  { href: "/app/benchmark", label: "Benchmark" },
  { href: "/app/settings", label: "Settings" },
  // Storage Center is intentionally hidden from the demo nav per scope reduction.
  // Route remains available at /app/storage for advanced users.
];

export function AppShell({
  children,
  capability,
  connectivity,
  demoMode = false,
}: {
  children: React.ReactNode;
  capability: CapabilityStatus;
  connectivity: ConnectivityStatus;
  demoMode?: boolean;
}) {
  const location = useLocation();
  const pathname = location.pathname;
  const [diagOpen, setDiagOpen] = React.useState(false);
  const staleBuild = useStaleBuild();
  const params = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const judgeMode = params.get("judge") === "1";
  const recordingMode = params.get("record") === "1";
  const judgeSteps = [
    "Load the synthetic sample document",
    "Scan locally and review findings",
    "Build the sanitized payload",
    "Approve (hash + revision + expiry)",
    "Run cloud analysis, then open Inspector",
    "Edit one character to see fail-closed",
  ];
  return (
    <div className="flex min-h-screen">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <aside className="hidden w-60 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:flex">
        <div className="p-4 text-lg font-semibold">ShieldDesk</div>
        <nav className="flex-1 space-y-1 px-2" aria-label="Primary">
          {NAV.map((n) => {
            const active = pathname === n.href;
            return (
              <Link
                key={n.href}
                to={n.href}
                className={`block rounded-lg px-3 py-2 text-sm ${active ? "bg-teal-50 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200" : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"}`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
          <button type="button" onClick={() => setDiagOpen(true)} className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
            <span className="font-medium">Diagnostics</span>
            <div className="flex gap-1">
              <CapabilityBadge status={capability.status} />
              <Badge tone={capability.appCheck === "token_ok" ? "green" : "amber"}>{capability.appCheck === "token_ok" ? "✓" : "!"}</Badge>
            </div>
          </button>
        </div>
        <DiagnosticsDrawer capability={capability} open={diagOpen} onClose={() => setDiagOpen(false)} onRecheck={() => window.dispatchEvent(new Event("shielddesk:recheck-capability"))} />
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 md:hidden">
          <span className="font-semibold">ShieldDesk</span>
          <div className="flex gap-2">
            <CapabilityBadge status={capability.status} />
            <ConnectivityBadge status={connectivity.status} />
          </div>
        </header>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="font-medium">Capability</span>
          <CapabilityBadge status={capability.status} />
          <Badge tone={connectivity.status === "online" ? "blue" : "amber"}>
            Cloud {connectivity.status === "online" ? "reachable" : "offline"}
          </Badge>
          <Badge tone={capability.appCheck === "token_ok" ? "green" : "amber"}>
            App Check {capability.appCheck ?? "unknown"}
          </Badge>
          <button
            type="button"
            className="rounded-md border border-slate-300 px-2 py-1 hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
            onClick={() => window.dispatchEvent(new Event("shielddesk:recheck-capability"))}
          >
            Re-check
          </button>
          <label className="ml-auto flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={demoMode}
              onChange={(e) => {
                const next = e.target.checked;
                void SettingsStore.set("demoMode", next);
                window.dispatchEvent(new CustomEvent<boolean>("shielddesk:demo-mode", { detail: next }));
              }}
            />
            Demo Mode
          </label>
          <ThemeToggle />
          {recordingMode && <Badge tone="red">● Recording mode</Badge>}
          {judgeMode && (
            <details className="relative">
              <summary className="cursor-pointer rounded-md border border-teal-300 px-2 py-1 dark:border-teal-700">Judge guide (6 steps)</summary>
              <ol className="absolute right-0 z-20 mt-1 w-64 rounded-lg border border-slate-200 bg-white p-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {judgeSteps.map((step, index) => (
                  <li key={step} className="py-1">{index + 1}. {step}</li>
                ))}
                <li className="mt-1 border-t pt-1"><Link className="text-teal-700 underline dark:text-teal-300" to="/app/workspace">Open Workspace →</Link></li>
              </ol>
            </details>
          )}
          <details className="relative">
            <summary className="cursor-pointer rounded-md border border-slate-300 px-2 py-1 dark:border-slate-600">Help</summary>
            <div className="absolute right-0 z-20 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              <Link className="block py-1 hover:underline" to="/app/privacy">How it works</Link>
              <Link className="block py-1 hover:underline" to="/app/settings">SDK verification</Link>
              <a className="block py-1 hover:underline" href="https://firebase.google.com/docs/ai-logic" target="_blank" rel="noreferrer">Firebase AI Logic docs</a>
            </div>
          </details>
        </div>
        <DataLocationStrip demoMode={demoMode} />
        {staleBuild && (
          <div role="status" className="flex flex-wrap items-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="font-medium">A newer ShieldDesk build is deployed.</span>
            <span>This tab is still running the bundle it loaded, so fixes made after it opened are not active here.</span>
            <button
              type="button"
              className="rounded-md border border-amber-400 px-2 py-1 font-medium hover:bg-amber-100 dark:border-amber-600 dark:hover:bg-amber-900/40"
              onClick={() => window.location.reload()}
            >
              Reload
            </button>
          </div>
        )}
        <main id="main-content" className="flex-1 p-4 md:p-6">{children}</main>
        <nav className="flex justify-around border-t border-slate-200 bg-white py-2 dark:border-slate-800 dark:bg-slate-900 md:hidden" aria-label="Mobile">
          {NAV.slice(0, 3).map((n) => (
            <Link key={n.href} to={n.href} className="text-xs text-slate-700 dark:text-slate-200">
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
