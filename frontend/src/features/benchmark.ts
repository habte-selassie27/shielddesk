// src/features/benchmark.ts
// Deterministic, fully labelled synthetic-corpus evaluation for the rule detectors.
//
// Every score on the Benchmark page is computed here by running the real scanner —
// nothing is hard-coded. Each planted value records its exact span at the moment it
// is written into the document, so ground truth cannot drift from the text.
//
// The corpus deliberately contains three things a single-line template corpus lacks:
//
//   1. Natural prose. Values sit inside clauses, with varied separators, casing and
//      punctuation, instead of `Field: <value> end.` lines.
//   2. Adversarial formatting the rules are known to miss — a line-wrapped IBAN, a
//      zero-width character inside a domain, an uncued personal name. Recall is
//      therefore measured, not guaranteed by construction.
//   3. Realistic look-alike text (version quads, part numbers, order references,
//      clause numbers) in 1 of every 3 documents. Precision therefore measures real
//      false positives instead of planted strings that were built to match a regex.
//
// Known limitation: the corpus is synthetic, so entity frequencies and the
// look-alike density are chosen, not sampled. Both are stated in `method`.

import type { FindingCategory } from "../domain/types";
import { scanText, applyRedactions } from "../privacy/scanner";

export const CORPUS_SEED = 2026;
export const CORPUS_DOCS_PER_GENRE = 20;
/** Documents that receive a look-alike paragraph: every third document. */
const LOOKALIKE_EVERY = 3;
/** Documents that receive a hard-to-format value: a minority, as in real corpora. */
const ADVERSARIAL_EVERY = 6;
const MAX_FAILURES = 12;

export interface CorpusEntity {
  type: FindingCategory;
  value: string;
  start: number;
  end: number;
}

export interface SyntheticDoc {
  id: string;
  genre: string;
  text: string;
  entities: CorpusEntity[];
}

// ---------------------------------------------------------------------------
// Corpus construction
// ---------------------------------------------------------------------------

/** A planted entity, or plain untagged prose. */
type Part = string | { entity: FindingCategory; text: string };

interface Ctx {
  /** Document number inside its genre (1-based). */
  n: number;
}

type Paragraph = (ctx: Ctx) => Part[];

const H = (entity: FindingCategory, text: string): Part => ({ entity, text });

/** Appends parts while recording the exact span of every tagged value. */
class DocBuilder {
  private readonly chunks: string[] = [];
  private readonly entities: CorpusEntity[] = [];
  private length = 0;

  add(parts: Part[]): void {
    for (const part of parts) {
      if (typeof part === "string") {
        this.chunks.push(part);
        this.length += part.length;
        continue;
      }
      const start = this.length;
      this.chunks.push(part.text);
      this.entities.push({
        type: part.entity,
        value: part.text,
        start,
        end: start + part.text.length,
      });
      this.length += part.text.length;
    }
  }

  build(id: string, genre: string): SyntheticDoc {
    return { id, genre, text: this.chunks.join(""), entities: this.entities };
  }
}

// --- Genre: vendor services agreement -------------------------------------

const VENDOR_SENSITIVE: Paragraph[] = [
  () => [
    "The Client is represented by ",
    H("name", "Ms. Selam Tadesse"),
    ", who can be reached at ",
    H("email", "selam.tadesse@northwind.example"),
    " or on ",
    H("phone", "+251 911 234 567"),
    " during business hours. ",
  ],
  () => [
    "Vendor invoices are payable within thirty days to ",
    H("iban", "DE89 3704 0044 0532 0130 00"),
    ", quoting the contract reference in the payment memo. ",
  ],
  () => [
    "Staging access uses the API key ",
    H("secret", "sk-EXAMPLE9fQ2Zr7Tn4Lx8Vb1Kd6M"),
    " and the administration console is restricted to ",
    H("ip", "203.0.113.42"),
    ". ",
  ],
  () => [
    "A payment card is held on file for incidental charges: ",
    H("card", "4111 1111 1111 1111"),
    ", expiring in December 2029. ",
  ],
  () => [
    "Formal notices must be delivered in writing to ",
    H("address", "42 Rift Valley Road"),
    ", Nairobi, or by recorded courier. ",
  ],
  () => [
    "Total fees for the first contract year are ",
    H("finance", "€85,000"),
    ", invoiced quarterly in arrears. ",
  ],
];

const VENDOR_PROSE: Paragraph[] = [
  () => [
    "This Services Agreement is made on March 3, 2026 between Northwind Logistics Ltd. and Brightpath Analytics GmbH, each a Party for the purposes of this document. ",
  ],
  () => [
    "Each Party shall keep the other's information confidential for five years after termination, and shall return or destroy all copies on request. ",
  ],
  () => [
    "Vendor shall deliver quarterly data audits together with a written remediation plan for any material finding. ",
  ],
  () => [
    "Either Party may terminate this Agreement on thirty days' written notice, subject to survival of the confidentiality and audit obligations. ",
  ],
  () => [
    "Independent contractor. Nothing in this Agreement creates a partnership, joint venture or employment relationship between the Parties, and neither Party may bind the other. Each Party is responsible for its own taxes, insurance and staffing costs. ",
  ],
  () => [
    "Limitation of liability. Neither Party is liable for indirect or consequential losses. Aggregate liability is capped at the fees paid in the twelve months before the claim, except for breach of confidentiality or wilful misconduct, which are uncapped. ",
  ],
  () => [
    "Entire agreement. This Agreement and its schedules are the entire agreement between the Parties and supersede earlier discussions. Amendments must be in writing and signed by both Parties. ",
  ],
];

// --- Genre: HR letter ------------------------------------------------------

const HR_SENSITIVE: Paragraph[] = [
  () => ["Dear ", H("name", "Amara Okoro"), ",\n\nThank you for your application to the Clinical Operations team. "],
  () => [
    "Employee: ",
    H("name", "Daniel Alemu"),
    " — confirmation of your annual leave entitlement follows below. ",
  ],
  () => [
    "Questions about this letter can go to ",
    H("email", "hr.ops@clinic.example"),
    " or to the people team on ",
    H("phone", "+44 20 7946 0958"),
    ". ",
  ],
  () => [
    "Your payroll identifier is ",
    H("identifier", "412-55-9081"),
    ", which the tax office uses for year-end filing. ",
  ],
  () => [
    "Please confirm your home address in the portal: ",
    H("address", "18 Cedar Avenue"),
    ", Bristol. ",
  ],
  () => [
    "Salary payments are made to ",
    H("iban", "GB82 WEST 1234 5698 7654 32"),
    " on the last working day of each month. ",
  ],
  () => [
    "A travel card is issued for the role: ",
    H("card", "5500 0000 0000 0004"),
    ", to be used for approved expenses only. ",
  ],
  () => [
    "The annual salary for this position is ",
    H("finance", "£64,200"),
    ", reviewed each April against the published band. ",
  ],
  () => [
    "Temporary VPN access uses the password: ",
    H("secret", "Tr0ub4dor3x"),
    " until your hardware token arrives. ",
  ],
];

const HR_PROSE: Paragraph[] = [
  () => [
    "Leave is accrued monthly and may be carried forward by up to five days into the next holiday year. ",
  ],
  () => [
    "Equipment is returned to the IT desk on your final day, including the laptop and the building pass. ",
  ],
  () => [
    "Annual leave. You are entitled to twenty-five days of paid leave each year in addition to public holidays. Requests are approved by your line manager, and at least two weeks' notice is expected for leave longer than three days. ",
  ],
  () => [
    "Probation. The first six months are a probationary period. During probation, notice is two weeks on either side; afterwards, notice is one month in writing. ",
  ],
  () => [
    "Data handling. Your personal data is processed to administer your employment. Records are retained for six years after your employment ends and then deleted, unless a legal hold applies. ",
  ],
  () => [
    "Sick leave. Report any absence to your manager before the start of your shift. A medical certificate is required for absences longer than three consecutive days. ",
  ],
];

// --- Genre: internal email thread -----------------------------------------

const EMAIL_SENSITIVE: Paragraph[] = [
  () => [
    "From: ",
    H("email", "analyst@brightpath.example"),
    "\nTo: Dana Whitfield <",
    H("email", "dana.whitfield@brightpath.example"),
    ">\nSubject: Q3 pipeline review\n\n",
  ],
  () => [
    "If the deck needs edits before Thursday, call me on ",
    H("phone", "+1 (415) 555-0100"),
    ". ",
  ],
  () => [
    "The read-only deploy key ",
    H("secret", "ghp_EXAMPLE9fQ2Zr7Tn4Lx8Vb1Kd6Mq3Wp"),
    " is valid only for the staging repository. ",
  ],
  () => [
    "The staging host ",
    H("ip", "10.12.4.17"),
    " was recycled overnight, so prefetch any dashboards you need. ",
  ],
  () => [
    "Pipeline value of ",
    H("finance", "USD 12,500"),
    " closed last week, mostly from renewals in the mid-market segment. ",
  ],
  () => [
    "The browser key ",
    H("secret", "AIzaEXAMPLE9fQ2Zr7Tn4Lx8Vb1Kd6Mq3Wp"),
    " is restricted to the reporting origin. ",
  ],
  () => ["Signed by ", H("name", "Priya Nair"), ", who owns the migration off the legacy warehouse. "],
  () => [
    "Quote the account number: ",
    H("identifier", "AC-88213"),
    " in every follow-up thread so finance can reconcile. ",
  ],
];

const EMAIL_PROSE: Paragraph[] = [
  () => ["Action items live on the shared board; please add owners before Thursday. "],
  () => ["We agreed to keep the weekly sync at thirty minutes and move detail into the written update. "],
  () => [
    "Context: we are consolidating three reporting pipelines into one warehouse this quarter. The cutover is planned for the last weekend of the month, with a read-only freeze starting on Friday evening. ",
  ],
  () => [
    "Risks called out in the review: the legacy exporter has no retry logic, the dashboards depend on a hand-maintained mapping table, and two of the scheduled jobs overlap by fifteen minutes. ",
  ],
  () => [
    "Next steps: Dana will publish the cutover runbook, the data team will add retries to the exporter, and we will walk the mapping table line by line before the freeze. ",
  ],
  () => [
    "Thanks to everyone who stayed late for the reconciliation. The totals matched on the second pass once the duplicated rows were removed from the extract. ",
  ],
];

// --- Look-alike text -------------------------------------------------------
// Non-sensitive strings that superficially resemble an entity. These are the
// real false-positive surface for a rule detector, so they are measured rather
// than hidden. Three of the six are genuinely misflagged by the current rules.

const LOOKALIKES: Array<() => Part[]> = [
  // Version quad: valid dotted-quad shape, all octets in range → ip detector.
  () => ["Release 2.10.14.3 shipped on Monday, one day behind the published window. "],
  // Second version quad from a different genre → ip detector.
  () => ["Firmware build 3.14.159.2 stays pinned for staging until the next freeze. "],
  // Part number with phone separators → phone detector.
  () => ["Part number 002 145 887 ships in the same crate as the sensor mount. "],
  // Order reference, not a labelled identifier → no detector should fire.
  () => ["Order INV-2026-0042 was fulfilled under the standard commercial terms. "],
  // Clause number, not an identifier → no detector should fire.
  () => ["Section 12.4(b) applies to overtime approvals in the same quarter. "],
  // Ticket reference, not an identifier → no detector should fire.
  () => ["Ticket #88231 was reopened by the vendor after the audit note. "],
];

// --- Adversarial formatting ------------------------------------------------
// Each of these is a genuine, labelled entity that the shipped rules do not
// catch. They rotate across documents so recall is measured honestly.

const ADVERSARIAL: Paragraph[] = [
  // Line-wrapped IBAN: group separators must be single spaces, a newline breaks the candidate.
  () => [
    "Remittance for the second quarter is sent to IBAN ",
    H("iban", "DE89 3704 0044\n0532 0130 00"),
    " exactly as printed in the invoice footer. ",
  ],
  // Zero-width joiner inside the domain: the pattern cannot span it.
  () => [
    "Forward the invitation to ",
    H("email", "amara.okoro@clinic\u200D.example"),
    " before the onboarding session on Friday. ",
  ],
  // Personal name with no title, salutation, party or signature cue.
  () => [
    "The transition lead is ",
    H("name", "Aisha Bello"),
    " and she will attend the handover in person. ",
  ],
];

const GENRES: Array<{
  id: string;
  title: string;
  sensitive: Paragraph[];
  prose: Paragraph[];
}> = [
  { id: "vendor", title: "VENDOR SERVICES AGREEMENT", sensitive: VENDOR_SENSITIVE, prose: VENDOR_PROSE },
  { id: "hr", title: "EMPLOYMENT LETTER", sensitive: HR_SENSITIVE, prose: HR_PROSE },
  { id: "email", title: "INTERNAL EMAIL THREAD", sensitive: EMAIL_SENSITIVE, prose: EMAIL_PROSE },
];

const SENSITIVE_PARAGRAPHS_PER_DOC = 5;
const PROSE_PARAGRAPHS_PER_DOC = 4;

function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const a = out[i];
    const b = out[j];
    if (a === undefined || b === undefined) continue;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

export function buildCorpus(): SyntheticDoc[] {
  const rand = mulberry32(CORPUS_SEED);
  const docs: SyntheticDoc[] = [];
  let docNumber = 0;

  for (const genre of GENRES) {
    for (let n = 1; n <= CORPUS_DOCS_PER_GENRE; n += 1) {
      const ctx: Ctx = { n };
      const id = `${genre.id}_${String(n).padStart(3, "0")}`;
      const builder = new DocBuilder();
      builder.add([`${genre.title} ${n}\n\n`]);

      // Entity-bearing clauses and plain prose are drawn separately so every
      // document keeps a comparable number of labelled values (3–15) while the
      // surrounding text still varies in length and register.
      const clauses = [
        ...shuffle(genre.sensitive, rand).slice(0, SENSITIVE_PARAGRAPHS_PER_DOC),
        ...shuffle(genre.prose, rand).slice(0, PROSE_PARAGRAPHS_PER_DOC),
      ];
      for (const paragraph of clauses) {
        builder.add(paragraph(ctx));
        builder.add(["\n\n"]);
      }

      if (docNumber % ADVERSARIAL_EVERY === 0) {
        const adversarial = ADVERSARIAL[Math.floor(docNumber / ADVERSARIAL_EVERY) % ADVERSARIAL.length];
        if (adversarial) {
          builder.add(adversarial(ctx));
          builder.add(["\n\n"]);
        }
      }

      if (docNumber % LOOKALIKE_EVERY === 0) {
        const lookalike = LOOKALIKES[Math.floor(docNumber / LOOKALIKE_EVERY) % LOOKALIKES.length];
        if (lookalike) {
          builder.add(lookalike());
          builder.add(["\n\n"]);
        }
      }

      builder.add([`End of synthetic record ${id}: all names, accounts and credentials are test data.\n`]);
      docs.push(builder.build(id, genre.id));
      docNumber += 1;
    }
  }

  return docs;
}

/** Deterministic PRNG. The corpus must be byte-identical on every machine. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/** Span-overlap matching: IoU must reach 0.5 for a detection to count. */
function overlapRatio(a: { start: number; end: number }, b: { start: number; end: number }): number {
  const intersection = Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
  const union = Math.max(a.end, b.end) - Math.min(a.start, b.start);
  return union > 0 ? intersection / union : 0;
}

const MATCH_IOU = 0.5;

export interface DetectorMetric {
  type: FindingCategory;
  groundTruth: number;
  detected: number;
  truePositives: number;
  falsePositives: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface FailureCase {
  /** Document the miss was found in. */
  docId: string;
  type: FindingCategory;
  /** Masked value: the corpus is synthetic, but raw values still stay out of reports. */
  masked: string;
  reason: string;
}

export interface BenchmarkResult {
  generatedAt: string;
  seed: number;
  corpusSize: number;
  docChars: { min: number; median: number; max: number };
  method: string;
  metrics: DetectorMetric[];
  leakRate: number;
  leakCount: number;
  totalEntities: number;
  misses: number;
  /** Detections in categories the corpus does not annotate; excluded from precision. */
  unlabeledDetections: number;
  failures: FailureCase[];
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid] ?? 0;
  const lower = sorted[mid - 1] ?? upper;
  return sorted.length % 2 === 1 ? upper : Math.round((lower + upper) / 2);
}

function maskValue(value: string): string {
  return `${value.slice(0, 2)}…(${value.length} chars)`;
}

/** Explain a miss using properties of the labelled value, not a guess. */
function missReason(entity: CorpusEntity): string {
  if (entity.value.includes("\n")) {
    return "Line-wrapped value: group separators must be a single space, so the newline breaks the candidate.";
  }
  if (entity.value.includes("\u200D") || entity.value.includes("\u200B")) {
    return "Zero-width character inside the value: the pattern cannot span it.";
  }
  if (entity.type === "name") {
    return "Name without a title, salutation, party or signature cue: the heuristic only fires on cues.";
  }
  return "No detector of this category overlapped the labelled span at IoU 0.5 or better.";
}

export function computeBenchmark(): BenchmarkResult {
  const docs = buildCorpus();
  const rows = new Map<FindingCategory, { gt: number; predicted: number; tp: number }>();
  const failures: FailureCase[] = [];
  const seenFailures = new Set<string>();
  const lengths: number[] = [];
  let leaks = 0;
  let totalEntities = 0;
  let truePositives = 0;

  const row = (type: FindingCategory) => {
    let entry = rows.get(type);
    if (!entry) {
      entry = { gt: 0, predicted: 0, tp: 0 };
      rows.set(type, entry);
    }
    return entry;
  };

  for (const doc of docs) {
    lengths.push(doc.text.length);
    const findings = scanText(doc.text);
    const claimed = new Set<number>();

    for (const entity of doc.entities) {
      totalEntities += 1;
      const entry = row(entity.type);
      entry.gt += 1;

      const matchIndex = findings.findIndex(
        (finding, index) =>
          !claimed.has(index) &&
          finding.category === entity.type &&
          overlapRatio(finding, entity) >= MATCH_IOU,
      );

      if (matchIndex >= 0) {
        claimed.add(matchIndex);
        entry.tp += 1;
        truePositives += 1;
        continue;
      }

      const key = `${entity.type}|${entity.value}`;
      if (!seenFailures.has(key) && failures.length < MAX_FAILURES) {
        seenFailures.add(key);
        failures.push({ docId: doc.id, type: entity.type, masked: maskValue(entity.value), reason: missReason(entity) });
      }
    }

    for (const finding of findings) {
      row(finding.category).predicted += 1;
    }

    const { sanitized } = applyRedactions(doc.text, findings);
    for (const entity of doc.entities) {
      if (sanitized.includes(entity.value)) leaks += 1;
    }
  }

  const metrics: DetectorMetric[] = [];
  let unlabeledDetections = 0;
  for (const [type, entry] of rows) {
    // A category the corpus never annotates cannot be scored for precision; its
    // detections are reported separately instead of being counted as errors.
    if (entry.gt === 0) {
      unlabeledDetections += entry.predicted;
      continue;
    }
    const falsePositives = Math.max(0, entry.predicted - entry.tp);
    const precision = entry.predicted === 0 ? 0 : entry.tp / entry.predicted;
    const recall = entry.tp / entry.gt;
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    metrics.push({
      type,
      groundTruth: entry.gt,
      detected: entry.predicted,
      truePositives: entry.tp,
      falsePositives,
      precision,
      recall,
      f1,
    });
  }
  metrics.sort((a, b) => a.type.localeCompare(b.type));

  const charStats = {
    min: lengths.length === 0 ? 0 : Math.min(...lengths),
    median: median(lengths),
    max: lengths.length === 0 ? 0 : Math.max(...lengths),
  };

  return {
    generatedAt: new Date().toISOString(),
    seed: CORPUS_SEED,
    corpusSize: docs.length,
    docChars: charStats,
    method:
      `${docs.length} deterministic synthetic documents (seed ${CORPUS_SEED}), ` +
      `${charStats.min}–${charStats.max} chars, prose clauses with varied formatting. ` +
      `Span overlap IoU ≥ ${MATCH_IOU}. Look-alike text (version quads, part numbers, ` +
      `order and clause references) in 1 of every ${LOOKALIKE_EVERY} documents. ` +
      `Rule detectors as shipped; no model verdicts.`,
    metrics,
    leakRate: totalEntities === 0 ? 0 : leaks / totalEntities,
    leakCount: leaks,
    totalEntities,
    misses: totalEntities - truePositives,
    unlabeledDetections,
    failures,
  };
}
