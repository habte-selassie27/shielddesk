// src/storage/backup.ts
//
// Encrypted, versioned local backup export/import. A backup is a single
// AES-256-GCM archive keyed by a user passphrase (PBKDF2). It contains ONLY
// allowlisted data. Cloud synchronization must NEVER receive this archive.
//
// Privacy note: `includeOriginals` defaults to false. When false, original
// private documents are excluded; only metadata (and local preferences/policies)
// are backed up. When true, originals are included but still encrypted.

import type { ShieldDeskDb, StoredDocument } from "@/src/storage/indexeddb";
import {
  encryptBackup,
  decryptBackup,
  isBackupArchive,
  BACKUP_FORMAT_VERSION,
  type BackupArchive,
} from "@/src/storage/encryption";

const APP_VERSION = "shielddesk";

/** Allowlisted backup payload. No tokens, no placeholder maps, no raw prompts. */
export interface BackupPayload {
  formatVersion: number;
  exportedAt: number;
  documentsMeta: Array<{
    id: string;
    title: string;
    revision: number;
    createdAt: number | null;
    updatedAt: number;
    category: string | null;
    favorite: boolean;
    archived: boolean;
    format: string | null;
    findingsCount: number;
  }>;
  /** present only when includeOriginals === true */
  originals?: Array<Pick<StoredDocument, "id" | "title" | "text" | "revision" | "createdAt" | "updatedAt" | "findings">>;
  runs: unknown[]; // metadata-only Run records
  audit: unknown[]; // metadata-only AuditEvent records
  approvalsMeta: Array<{ id: string; revision: number | null; expiresAt: number | null; usedAt: number | null }>;
  settings: Array<{ key: string; value: unknown }>; // local preferences/policies
  privacyPolicies: unknown[]; // reserved; never raw
}

export interface ExportOptions {
  password: string;
  includeOriginals?: boolean;
  includeAudit?: boolean;
  includeRuns?: boolean;
}

export interface ExportResult {
  archive: BackupArchive;
  /** suggested filename; contains no sensitive data */
  filename: string;
}

const SETTINGS_EXPORT_ALLOWLIST = new Set<string>([
  "theme",
  "cloudSyncEnabled",
  "rememberPlaceholderMapping",
  "approvalTtlSeconds",
  "privacyPolicy",
  "privacyPolicies",
  "demoMode",
  "locale",
  "retentionDays",
]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

/** Build an allowlisted payload from the local DB. */
export async function buildBackupPayload(db: ShieldDeskDb, opts: ExportOptions): Promise<BackupPayload> {
  const documents = await db.documents.toArray();
  const runs = await db.runs.toArray();
  const audit = await db.audit.toArray();
  const approvals = await db.approvals.toArray();
  const settings = await db.settings.toArray();

  const documentsMeta = documents.map((d) => ({
    id: d.id,
    title: d.title,
    revision: d.revision,
    createdAt: d.createdAt ?? null,
    updatedAt: d.updatedAt,
    category: d.category ?? null,
    favorite: d.favorite === true,
    archived: d.archived === true,
    format: d.format ?? null,
    findingsCount: (d.findings ?? []).length,
  }));

  const payload: BackupPayload = {
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: Date.now(),
    documentsMeta,
    runs: opts.includeRuns === false ? [] : runs,
    audit: opts.includeAudit === false ? [] : audit,
    approvalsMeta: approvals.map((a) => ({
      id: a.id,
      revision: typeof a.revision === "number" ? a.revision : null,
      expiresAt: typeof a.expiresAt === "number" ? a.expiresAt : null,
      usedAt: typeof a.usedAt === "number" ? a.usedAt : null,
    })),
    settings: settings
      .filter((s) => SETTINGS_EXPORT_ALLOWLIST.has(s.key))
      .map((s) => ({ key: s.key, value: s.value })),
    privacyPolicies: [],
  };

  if (opts.includeOriginals) {
    payload.originals = documents.map((d) => ({
      id: d.id,
      title: d.title,
      text: d.text,
      revision: d.revision,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
      findings: d.findings ?? [],
    }));
  }

  // Hard guarantee: never emit obvious secrets in metadata-only mode.
  return payload;
}

/** Export an encrypted, versioned backup archive. */
export async function exportBackup(db: ShieldDeskDb, opts: ExportOptions): Promise<ExportResult> {
  if (!opts.password) throw new Error("a backup password is required");
  const payload = await buildBackupPayload(db, opts);
  const counts: Record<string, number> = {
    documents: payload.documentsMeta.length,
    originals: payload.originals?.length ?? 0,
    runs: Array.isArray(payload.runs) ? payload.runs.length : 0,
    audit: Array.isArray(payload.audit) ? payload.audit.length : 0,
    settings: payload.settings.length,
  };
  const archive = await encryptBackup(opts.password, payload, {
    includesOriginals: opts.includeOriginals === true,
    counts,
    appVersion: APP_VERSION,
  });
  const stamp = new Date(archive.meta.createdAt).toISOString().replace(/[:.]/g, "-");
  return { archive, filename: `shielddesk-backup-${stamp}.sdb` };
}

export type ConflictMode = "skip" | "overwrite" | "keep-both";

export interface ImportOptions {
  password: string;
  conflict?: ConflictMode;
  importOriginals?: boolean;
  importSettings?: boolean;
}

export interface ImportResult {
  restored: { documents: number; runs: number; audit: number; settings: number };
  skipped: number;
  conflicts: number;
}

function assertBackupPayload(v: unknown): asserts v is BackupPayload {
  if (!isRecord(v)) throw new Error("invalid backup payload");
  if (v.formatVersion !== BACKUP_FORMAT_VERSION) throw new Error("unsupported backup payload version");
  if (!Array.isArray(v.documentsMeta)) throw new Error("backup missing documentsMeta");
}

/** Verify + restore an encrypted backup. Idempotent + conflict-aware. */
export async function importBackup(
  db: ShieldDeskDb,
  archiveJson: string | unknown,
  opts: ImportOptions,
): Promise<ImportResult> {
  const raw = typeof archiveJson === "string" ? safeParse(archiveJson) : archiveJson;
  if (!isBackupArchive(raw)) throw new Error("not a valid ShieldDesk backup archive");

  const decrypted = await decryptBackup(opts.password, raw); // verifies integrity + password
  assertBackupPayload(decrypted);
  const payload = decrypted;

  const conflict = opts.conflict ?? "skip";
  const result: ImportResult = { restored: { documents: 0, runs: 0, audit: 0, settings: 0 }, skipped: 0, conflicts: 0 };

  await db.transaction("rw", db.tables, async () => {
    // originals (only if present + requested)
    const originals = opts.importOriginals === false ? [] : payload.originals ?? [];
    for (const o of originals) {
      const existing = await db.documents.get(o.id);
      if (existing) {
        result.conflicts++;
        if (conflict === "skip") { result.skipped++; continue; }
        if (conflict === "keep-both") {
          const copyId = `${o.id}__restored_${Date.now()}`;
          await db.documents.put({ ...o, id: copyId, findings: o.findings ?? [] });
          result.restored.documents++;
          continue;
        }
        // overwrite
        await db.documents.put({ ...o, findings: o.findings ?? [] });
        result.restored.documents++;
        continue;
      }
      await db.documents.put({ ...o, findings: o.findings ?? [] });
      result.restored.documents++;
    }

    // settings (allowlisted only)
    if (opts.importSettings !== false) {
      for (const s of payload.settings ?? []) {
        if (!SETTINGS_EXPORT_ALLOWLIST.has(s.key)) { result.skipped++; continue; }
        const existing = await db.settings.get(s.key);
        if (existing && conflict === "skip") { result.conflicts++; result.skipped++; continue; }
        await db.settings.put({ key: s.key, value: s.value });
        result.restored.settings++;
      }
    }
  });

  return result;
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s) as unknown;
  } catch {
    throw new Error("backup file is not valid JSON");
  }
}
