// app/page.tsx
import { Link, useNavigate } from "react-router-dom";
import { DataLocationStrip } from "@/src/components/ui/DataLocationStrip";
import { DocumentStore } from "@/src/storage/indexeddb";
import { DEMO_DOCUMENT_TITLE, makeDemoDocumentText } from "@/src/features/demo";

export default function Landing() {
  const navigate = useNavigate();
  const loadSample = async () => {
    const id = `doc-sample-${Date.now()}`;
    await DocumentStore.put({
      id,
      title: DEMO_DOCUMENT_TITLE,
      text: makeDemoDocumentText(),
      revision: 1,
      updatedAt: Date.now(),
      findings: [],
    });
    navigate(`/app/workspace/${id}`);
  };

  return (
    <main className="min-h-screen">
      <DataLocationStrip />
      <div className="mx-auto max-w-5xl px-6 py-12">
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight md:text-5xl">
          Confidential documents, analyzed without handing them over.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-slate-600 dark:text-slate-300">
          ShieldDesk inspects on your device first. The cloud only sees a sanitized payload you reviewed and approved — and every run records where inference really happened.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to="/app/workspace" className="rounded-lg bg-teal-600 px-5 py-2.5 font-medium text-white hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-500">
            Open the workspace
          </Link>
          <button type="button" onClick={() => void loadSample()} className="rounded-lg border border-slate-300 px-5 py-2.5 font-medium hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800">
            Try with a sample
          </button>
          <Link to="/app" className="self-center text-sm text-teal-700 underline dark:text-teal-300">How it works</Link>
        </div>

        <section className="mt-10 grid gap-4 md:grid-cols-3" aria-label="How ShieldDesk works">
          <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 dark:border-teal-900 dark:bg-teal-950/30">
            <h2 className="font-semibold">1 · Local</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Raw text, deterministic detectors and on-device suggestions stay on this device.</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
            <h2 className="font-semibold">2 · Approval gate</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">You see the exact payload. Approval binds its hash, the revision and an expiry. Edit anything and it dies.</p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/30">
            <h2 className="font-semibold">3 · Cloud</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Firebase AI Logic runs only on the approved payload. The Inspector shows the source the SDK actually reported.</p>
          </div>
        </section>

        <section className="mt-8 grid gap-4 md:grid-cols-3 text-sm">
          <div><h3 className="font-semibold">Fail closed</h3><p className="mt-1 text-slate-500">If a mode cannot be verified, nothing is sent. Blocked transmissions are counted.</p></div>
          <div><h3 className="font-semibold">Hash-bound approval</h3><p className="mt-1 text-slate-500">One approval, one run, short expiry, byte-for-byte payload check.</p></div>
          <div><h3 className="font-semibold">Observed source</h3><p className="mt-1 text-slate-500">ON_DEVICE or IN_CLOUD as reported by the SDK — never guessed from latency.</p></div>
        </section>

        <p className="mt-10 max-w-3xl text-xs text-slate-500">
          ShieldDesk is a defense-in-depth privacy tool, not a compliance certification. Detection can miss sensitive information. You review everything before anything leaves your device.
        </p>
      </div>
    </main>
  );
}
