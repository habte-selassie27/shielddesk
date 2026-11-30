// src/pages/Landing.tsx
// One-screen product story: raw text stays on the device, the cloud only sees
// an approved payload, and every run records the observed inference source.
// No live inference here — the run panel is an explicitly labelled illustration.

import { Link } from "react-router-dom";
import { DataLocationStrip } from "@/src/components/ui/DataLocationStrip";
import benchmark from "../../../benchmark-results.json";

const primaryCta =
  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-3 text-base font-medium text-white shadow-sm transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 dark:ring-offset-slate-950";
const navCta =
  "inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 dark:ring-offset-slate-950";
const secondaryCta =
  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-base font-medium text-slate-800 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 dark:ring-offset-slate-950";
const navLink =
  "rounded-md px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white";
const footerLink =
  "text-sm text-slate-600 transition-colors hover:text-teal-800 dark:text-slate-400 dark:hover:text-teal-300";

function ShieldMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 2.5 4.5 5.4v6.1c0 4.5 3.1 8.6 7.5 10 4.4-1.4 7.5-5.5 7.5-10V5.4L12 2.5Z"
        className="fill-teal-700/10 stroke-teal-700 dark:fill-teal-400/10 dark:stroke-teal-400"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="m8.9 12 2.2 2.2 4-4.4"
        className="stroke-teal-700 dark:stroke-teal-400"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SourcePill({ source, label }: { source: "ON_DEVICE" | "IN_CLOUD"; label: string }) {
  const local = source === "ON_DEVICE";
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${
          local
            ? "bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-200"
            : "bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200"
        }`}
      >
        <span aria-hidden="true">●</span>
        {source}
      </span>
    </div>
  );
}

function RunIllustration() {
  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-tr from-teal-200/50 via-sky-200/30 to-transparent blur-2xl dark:from-teal-500/10 dark:via-sky-500/10"
        aria-hidden="true"
      />
      <figure className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/30">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldMark className="h-5 w-5" />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Vendor services agreement
            </span>
          </div>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
            Single use
          </span>
        </div>

        <div className="space-y-3 p-4">
          <dl className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-lg border border-slate-200 p-2 dark:border-slate-800">
              <dt className="text-slate-500 dark:text-slate-400">Payload hash</dt>
              <dd className="mt-0.5 font-mono text-[11px] text-slate-800 dark:text-slate-200">a3f9…8c21</dd>
            </div>
            <div className="rounded-lg border border-slate-200 p-2 dark:border-slate-800">
              <dt className="text-slate-500 dark:text-slate-400">Revision</dt>
              <dd className="mt-0.5 font-mono text-[11px] text-slate-800 dark:text-slate-200">7</dd>
            </div>
            <div className="rounded-lg border border-slate-200 p-2 dark:border-slate-800">
              <dt className="text-slate-500 dark:text-slate-400">Expires</dt>
              <dd className="mt-0.5 font-mono text-[11px] text-slate-800 dark:text-slate-200">09:41</dd>
            </div>
          </dl>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Approved payload
            </div>
            <p className="mt-2 font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              Vendor will invoice{" "}
              <span className="rounded bg-teal-100 px-1 text-teal-900 dark:bg-teal-900/60 dark:text-teal-200">
                [ORGANIZATION_1]
              </span>{" "}
              at{" "}
              <span className="rounded bg-teal-100 px-1 text-teal-900 dark:bg-teal-900/60 dark:text-teal-200">
                [EMAIL_1]
              </span>
              . Payment to{" "}
              <span className="rounded bg-teal-100 px-1 text-teal-900 dark:bg-teal-900/60 dark:text-teal-200">
                [IBAN_1]
              </span>
              .
            </p>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <SourcePill source="ON_DEVICE" label="Local scan" />
            <SourcePill source="IN_CLOUD" label="Cloud analysis" />
          </div>
        </div>

        <figcaption className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Illustrative interface · synthetic values, not a recorded run
        </figcaption>
      </figure>
    </div>
  );
}

const STEPS = [
  {
    title: "Inspect on this device",
    body: "Deterministic detectors and on-device suggestions run in your browser. Names, emails, IBANs, cards, credentials and more are found before anything is transmitted.",
    icon: (
      <path
        d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z M12 12v9 M4 7.5 12 12l8-4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    title: "Approve exactly what is sent",
    body: "Review every redaction, preview the byte-for-byte payload, then approve. The approval binds its SHA-256 hash, the document revision and a short expiry — and works once.",
    icon: (
      <path
        d="M7 10V7a5 5 0 0 1 10 0v3 M5.5 10h13v10h-13V10Z M12 14v2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    title: "Analyze in the cloud",
    body: "Firebase AI Logic receives only the approved payload. The Inspector records the inference source the SDK actually reported, alongside latency and status.",
    icon: (
      <path
        d="M7 18a4 4 0 0 1-.6-8 5.5 5.5 0 0 1 10.7-1.2A3.8 3.8 0 0 1 17.5 18H7Z M12 12v6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
];

const TRUST = [
  {
    title: "Fails closed",
    body: "If a mode cannot be verified, nothing is sent. Blocked transmissions are counted and shown in the audit log.",
    icon: <path d="M12 3 4 6v6c0 4.4 3.4 8.4 8 9 4.6-.6 8-4.6 8-9V6l-8-3Z M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />,
  },
  {
    title: "Hash-bound approval",
    body: "One approval authorizes one run. The payload is re-hashed at send time, so a single edited character voids it.",
    icon: <path d="M9 7 4 12l5 5 M15 7l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />,
  },
  {
    title: "Observed source",
    body: "ON_DEVICE or IN_CLOUD as reported by the SDK response — never guessed from latency or assumed from the request.",
    icon: (
      <path
        d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    title: "Metadata-only audit",
    body: "Runs and audit events keep timings, hashes and character counts. Never document text, never the placeholder map.",
    icon: <path d="M7 3.5h7l4 4v13H7v-17Z M10 12h5 M10 15.5h5 M14 3.5v4h4" strokeLinecap="round" strokeLinejoin="round" />,
  },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <DataLocationStrip />

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-6">
          <Link to="/" className="flex items-center gap-2 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500">
            <ShieldMark className="h-7 w-7" />
            <span className="text-lg font-semibold tracking-tight">ShieldDesk</span>
          </Link>
          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Landing">
            <a href="#how-it-works" className={navLink}>
              How it works
            </a>
            <a href="#evidence" className={navLink}>
              Evidence
            </a>
            <Link to="/app/inspector" className={navLink}>
              Inspector
            </Link>
            <Link to="/app/benchmark" className={navLink}>
              Benchmark
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link to="/app/workspace" className={navCta}>
              Open the workspace
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800">
          <div
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60rem_32rem_at_70%_-10%,rgba(13,148,136,0.14),transparent)] dark:bg-[radial-gradient(60rem_32rem_at_70%_-10%,rgba(45,212,191,0.10),transparent)]"
            aria-hidden="true"
          />
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-900 dark:border-teal-900 dark:bg-teal-950/50 dark:text-teal-200">
                <span className="h-1.5 w-1.5 rounded-full bg-teal-600 dark:bg-teal-400" aria-hidden="true" />
                Firebase AI Logic · hybrid inference as a privacy control
              </span>

              <h1 className="mt-5 max-w-2xl text-4xl font-bold leading-[1.1] tracking-tight text-balance sm:text-5xl lg:text-6xl">
                Confidential documents, analyzed without handing them over.
              </h1>

              <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
                ShieldDesk inspects on your device first. You review every redaction and approve a
                hash-bound payload — and the cloud only ever sees that. Every run records where
                inference really happened.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/app/workspace" className={primaryCta}>
                  Open the workspace
                  <span aria-hidden="true">→</span>
                </Link>
                <Link to="/app/workspace" className={secondaryCta}>
                  Try a synthetic sample
                </Link>
              </div>

              <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600 dark:text-slate-400">
                {["No account needed", "Raw text stays in your browser", "Approvals expire and work once"].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" aria-hidden="true">
                      <path d="m4.5 10.5 3.5 3.5 7.5-8" className="stroke-teal-600 dark:stroke-teal-400" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </svg>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <RunIllustration />
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" aria-labelledby="how-it-works-heading" className="scroll-mt-20 border-b border-slate-200 py-16 dark:border-slate-800 lg:py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">How it works</p>
              <h2 id="how-it-works-heading" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                Local by default. Cloud by approval.
              </h2>
              <p className="mt-3 text-lg text-slate-600 dark:text-slate-400">
                A single request ID connects the document, the redactions, the approval, the
                Firebase call and the evidence — so nothing is claimed that cannot be shown.
              </p>
            </div>

            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="relative flex flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-teal-700 text-sm font-bold text-white dark:bg-teal-600">
                      {index + 1}
                    </span>
                    <svg viewBox="0 0 24 24" className="h-6 w-6 text-teal-700 dark:text-teal-400" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      {step.icon}
                    </svg>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{step.body}</p>
                </li>
              ))}
            </ol>

            <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-900">Device boundary</span>
              <span aria-hidden="true">→</span>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">Approval gate</span>
              <span aria-hidden="true">→</span>
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-blue-900 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200">Cloud AI boundary</span>
              <span className="ml-1">Raw text never crosses the second arrow.</span>
            </div>
          </div>
        </section>

        {/* Trust */}
        <section aria-labelledby="trust-heading" className="border-b border-slate-200 bg-slate-50 py-16 dark:border-slate-800 dark:bg-slate-900/40 lg:py-20">
          <div className="mx-auto max-w-6xl px-6">
            <h2 id="trust-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">
              Built to be checked, not trusted.
            </h2>
            <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">
              The privacy boundary is enforced in code and visible in the interface — not a sentence
              in a policy.
            </p>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {TRUST.map((item) => (
                <div key={item.title} className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <svg viewBox="0 0 24 24" className="h-6 w-6 text-teal-700 dark:text-teal-400" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    {item.icon}
                  </svg>
                  <h3 className="mt-3 font-semibold">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Measured evidence */}
        <section id="evidence" aria-labelledby="evidence-heading" className="scroll-mt-20 border-b border-slate-200 py-16 dark:border-slate-800 lg:py-20">
          <div className="mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-[1fr_1.1fr] lg:items-center">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">Evidence</p>
              <h2 id="evidence-heading" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                Detection is measured, including its misses.
              </h2>
              <p className="mt-3 text-slate-600 dark:text-slate-400">
                Every detector is evaluated against a generated corpus with ground-truth labels. The
                results — precision, recall and published failure cases — ship with the app.
              </p>
              <Link to="/app/benchmark" className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-teal-800 hover:underline dark:text-teal-300">
                Read the benchmark and failure cases
                <span aria-hidden="true">→</span>
              </Link>
              <p className="mt-4 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-500">
                Rule detectors only, span-overlap IoU ≥ 0.5. Synthetic documents; no real people,
                organizations or credentials. Detection can miss sensitive information, and the
                published results say where.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                { value: benchmark.corpusSize, label: "synthetic documents", note: "Generated, labelled corpus" },
                { value: benchmark.totalEntities, label: "ground-truth entities", note: "Across 8 entity classes" },
                { value: benchmark.leakCount, label: "verbatim leaks", note: "Under default redactions" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-slate-200 bg-white p-5 text-center dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-3xl font-bold tracking-tight text-teal-800 dark:text-teal-300">
                    {stat.value.toLocaleString("en-US")}
                  </div>
                  <div className="mt-1 text-sm font-medium">{stat.label}</div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{stat.note}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section aria-labelledby="closing-heading" className="py-16 lg:py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="relative overflow-hidden rounded-2xl border border-teal-800/20 bg-teal-800 px-6 py-10 text-white dark:border-teal-500/20 dark:bg-teal-900 sm:px-10">
              <div
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(40rem_20rem_at_90%_0%,rgba(255,255,255,0.16),transparent)]"
                aria-hidden="true"
              />
              <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
                <div>
                  <h2 id="closing-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">
                    Watch it fail closed.
                  </h2>
                  <p className="mt-2 max-w-xl text-teal-50/90">
                    Load the sample agreement, approve a payload, then change one character and see
                    the run blocked. The Inspector shows the source that actually answered.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link
                    to="/app/workspace"
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-white px-5 py-3 font-medium text-teal-900 shadow-sm transition-colors hover:bg-teal-50 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-teal-800 dark:ring-offset-teal-900"
                  >
                    Open the workspace
                    <span aria-hidden="true">→</span>
                  </Link>
                  <Link
                    to="/app/inspector"
                    className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-white/30 px-5 py-3 font-medium text-white transition-colors hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-teal-800 dark:ring-offset-teal-900"
                  >
                    See the Inspector
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <div className="flex flex-col gap-8 md:flex-row md:justify-between">
            <div className="max-w-sm">
              <div className="flex items-center gap-2">
                <ShieldMark className="h-6 w-6" />
                <span className="font-semibold">ShieldDesk</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                A privacy-first document workspace built on Firebase AI Logic hybrid inference.
                Apache-2.0 licensed.
              </p>
            </div>
            <nav className="grid grid-cols-2 gap-x-12 gap-y-2" aria-label="Footer">
              <Link to="/app/workspace" className={footerLink}>Workspace</Link>
              <Link to="/app/privacy" className={footerLink}>Privacy Firewall</Link>
              <Link to="/app/inspector" className={footerLink}>Inference Inspector</Link>
              <Link to="/app/benchmark" className={footerLink}>Benchmark</Link>
              <Link to="/app/audit" className={footerLink}>Audit log</Link>
              <Link to="/app/settings" className={footerLink}>Settings</Link>
            </nav>
          </div>
          <p className="mt-8 max-w-3xl text-xs leading-relaxed text-slate-500 dark:text-slate-500">
            ShieldDesk is a defense-in-depth privacy tool, not a compliance certification. Detection
            can miss sensitive information, and on-device model availability varies by browser and
            hardware. You review everything before anything leaves your device.
          </p>
        </div>
      </footer>
    </div>
  );
}
