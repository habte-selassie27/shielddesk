import * as React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Landing from "./pages/Landing";
import AppLayout from "./layouts/AppLayout";

// Route-level code splitting: the landing page stays light and heavy
// Firebase-dependent screens load on demand.
const Overview = React.lazy(() => import("./pages/Overview"));
const Workspace = React.lazy(() => import("./pages/Workspace"));
const AnalysisStudio = React.lazy(() => import("./pages/AnalysisStudio"));
const Privacy = React.lazy(() => import("./pages/Privacy"));
const Inspector = React.lazy(() => import("./pages/Inspector"));
const RequestDetail = React.lazy(() => import("./pages/RequestDetail"));
const Playground = React.lazy(() => import("./pages/Playground"));
const Audit = React.lazy(() => import("./pages/Audit"));
const Benchmark = React.lazy(() => import("./pages/Benchmark"));
const Storage = React.lazy(() => import("./pages/Storage"));
const Settings = React.lazy(() => import("./pages/Settings"));
const Spike = React.lazy(() => import("./pages/Spike"));

const withShell = (page: React.ReactNode) => <AppLayout>{page}</AppLayout>;

export default function App() {
  return (
    <React.Suspense fallback={<div className="p-6" role="status">Loading…</div>}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/spike" element={<Spike />} />
        <Route path="/app" element={withShell(<Overview />)} />
        <Route path="/app/workspace" element={withShell(<Workspace />)} />
        <Route path="/app/workspace/:id" element={withShell(<AnalysisStudio />)} />
        <Route path="/app/privacy" element={withShell(<Privacy />)} />
        <Route path="/app/inspector" element={withShell(<Inspector />)} />
        <Route path="/app/inspector/:requestId" element={withShell(<RequestDetail />)} />
        <Route path="/app/playground" element={withShell(<Playground />)} />
        <Route path="/app/audit" element={withShell(<Audit />)} />
        <Route path="/app/benchmark" element={withShell(<Benchmark />)} />
        <Route path="/app/storage" element={withShell(<Storage />)} />
        <Route path="/app/settings" element={withShell(<Settings />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </React.Suspense>
  );
}
