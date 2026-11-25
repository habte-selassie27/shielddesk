// components/layout/AppShell.tsx
"use client";
import * as React from "react";
import { useLocation, Link } from "react-router-dom";
import { CapabilityBadge } from "@/src/components/ui/CapabilityBadge";
import { ConnectivityBadge } from "@/src/components/ui/ConnectivityBadge";
import { DataLocationStrip } from "@/src/components/ui/DataLocationStrip";
import { Badge } from "@/src/components/ui/primitives";
import type { CapabilityStatus, ConnectivityStatus } from "@/src/domain/types";

const NAV = [
  { href: "/app", label: "Overview" },
  { href: "/app/workspace", label: "Workspace" },
  { href: "/app/privacy", label: "Privacy Firewall" },
  { href: "/app/inspector", label: "Inference Inspector" },
  { href: "/app/playground", label: "Playground" },
  { href: "/app/audit", label: "Audit" },
  { href: "/app/benchmark", label: "Benchmark" },
  { href: "/app/settings", label: "Settings" },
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
          <div className="text-xs font-medium text-slate-500">Capability</div>
          <div className="flex flex-wrap gap-2">
            <CapabilityBadge status={capability.status} />
            <Badge tone={capability.appCheck === "token_ok" ? "green" : "amber"}>
              App Check {capability.appCheck ?? "unknown"}
            </Badge>
            <ConnectivityBadge status={connectivity.status} />
          </div>
          <p className="text-xs text-slate-400">{capability.message}</p>
        </div>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 md:hidden">
          <span className="font-semibold">ShieldDesk</span>
          <div className="flex gap-2">
            <CapabilityBadge status={capability.status} />
            <ConnectivityBadge status={connectivity.status} />
          </div>
        </header>
        <DataLocationStrip demoMode={demoMode} />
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
