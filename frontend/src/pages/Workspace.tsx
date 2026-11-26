// app/app/workspace/page.tsx
"use client";
import * as React from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle, Check, Copy, FileText, Pencil, Plus, Search, Trash2, UploadCloud, X,
} from "lucide-react";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { DocumentStore, type StoredDocument } from "@/src/storage/indexeddb";
import { EventAuditStore, auditDocumentCreated } from "@/src/features/audit";

function newId(): string {
  return `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatWhen(ms: number): string {
  const diff = Date.now() - ms;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} h ago`;
  return new Date(ms).toLocaleDateString();
}

function statusOf(doc: StoredDocument): { label: string; tone: "slate" | "green" | "teal" } {
  if (!doc.text.trim()) return { label: "Empty", tone: "slate" };
  if ((doc.findings ?? []).length === 0) return { label: "Not scanned", tone: "slate" };
  return { label: `Scanned · ${doc.findings.length} findings`, tone: "green" };
}

export default function WorkspacePage() {
  const [docs, setDocs] = React.useState<StoredDocument[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [title, setTitle] = React.useState("");
  const [initialText, setInitialText] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [announce, setAnnounce] = React.useState("");
  const [dragging, setDragging] = React.useState(false);
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameValue, setRenameValue] = React.useState("");
  const [deleteTarget, setDeleteTarget] = React.useState<StoredDocument | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const titleRef = React.useRef<HTMLTextAreaElement>(null);

  const refresh = React.useCallback(async () => {
    try {
      const list = await DocumentStore.list();
      setDocs(list.sort((a, b) => b.updatedAt - a.updatedAt));
    } catch {
      setError("Local storage is unavailable. Documents cannot be saved on this device.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { void refresh(); }, [refresh]);

  const persistNew = async (text: string, t: string): Promise<StoredDocument> => {
    const doc: StoredDocument = {
      id: newId(),
      title: t.trim() || "Untitled document",
      text,
      revision: 1,
      updatedAt: Date.now(),
      findings: [],
    };
    await DocumentStore.put(doc);
    await EventAuditStore.append(auditDocumentCreated(doc.id));
    await refresh();
    return doc;
  };

  const createDoc = async () => {
    setError(null);
    try {
      await persistNew(initialText, title);
      setTitle("");
      setInitialText("");
      setAnnounce("Document created on this device.");
    } catch {
      setError("Could not create the document. Check available browser storage.");
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const allowed = file.type.startsWith("text/") || /\.(txt|md|markdown)$/i.test(file.name);
    if (!allowed) {
      setError("Only text files (.txt, .md) can be imported. Raw text stays on this device.");
      return;
    }
    if (file.size > 2_000_000) {
      setError("That file is too large for this browser-only MVP (2 MB limit).");
      return;
    }
    try {
      const text = await file.text();
      await persistNew(text, file.name.replace(/\.(txt|md|markdown)$/i, ""));
      setAnnounce(`Imported ${file.name}. Nothing left this device.`);
    } catch {
      setError("Could not read that file.");
    }
  };

  const duplicate = async (doc: StoredDocument) => {
    await persistNew(doc.text, `Copy of ${doc.title}`);
    setAnnounce("Document duplicated locally.");
  };

  const commitRename = async (doc: StoredDocument) => {
    const next = renameValue.trim();
    setRenamingId(null);
    if (!next || next === doc.title) return;
    await DocumentStore.put({ ...doc, title: next, updatedAt: Date.now() });
    await refresh();
    setAnnounce("Document renamed.");
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await DocumentStore.delete(deleteTarget.id);
    setDeleteTarget(null);
    await refresh();
    setAnnounce("Document deleted from this device.");
  };

  const visible = docs.filter((d) => d.title.toLowerCase().includes(search.toLowerCase().trim()));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Workspace</h1>
          <p className="mt-1 text-sm text-slate-500">
            Documents are stored only in this browser. Nothing is uploaded or shared.
          </p>
        </div>
        <Badge tone="teal">Local-only storage</Badge>
      </div>

      <div aria-live="polite" className="sr-only">{announce}</div>
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error" className="ml-auto"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-teal-600" aria-hidden="true" />
            <h2 className="font-semibold">New document</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">Create a blank document or paste text now. You can edit it later.</p>
          <div className="mt-3 space-y-2">
            <label htmlFor="new-title" className="block text-xs font-medium text-slate-500">Title</label>
            <input
              id="new-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Vendor agreement — Acme"
              aria-label="Document title"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30 dark:border-slate-600 dark:bg-slate-800"
            />
            <label htmlFor="new-text" className="block text-xs font-medium text-slate-500">Initial text (optional)</label>
            <textarea
              id="new-text"
              ref={titleRef}
              value={initialText}
              onChange={(e) => setInitialText(e.target.value)}
              rows={4}
              placeholder="Paste confidential text here — it stays on this device."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30 dark:border-slate-600 dark:bg-slate-800"
              autoComplete="off"
              spellCheck={false}
            />
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void createDoc()}>
                <FileText className="h-4 w-4" aria-hidden="true" /> Create
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-center gap-2">
            <UploadCloud className="h-4 w-4 text-teal-600" aria-hidden="true" />
            <h2 className="font-semibold">Import a text file</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">.txt or .md, up to 2 MB. File contents never leave this device.</p>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void importFile(e.dataTransfer.files?.[0]);
            }}
            className={`mt-3 flex min-h-[160px] flex-col items-center justify-center rounded-lg border-2 border-dashed p-4 text-center transition-colors ${
              dragging ? "border-teal-500 bg-teal-50 dark:bg-teal-950/30" : "border-slate-300 dark:border-slate-600"
            }`}
          >
            <UploadCloud className="h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-sm text-slate-500">Drop a file here, or choose one below.</p>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.md,.markdown,text/plain,text/markdown"
              className="sr-only"
              aria-label="Choose a text file"
              onChange={(e) => {
                void importFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => fileRef.current?.click()}>
              Choose file
            </Button>
          </div>
        </Card>
      </div>

      <Card className="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
          <div>
            <h2 className="font-semibold">Documents</h2>
            <p className="text-xs text-slate-500">{docs.length} stored locally · metadata only leaves this device if you enable sync</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Search className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents"
              aria-label="Search documents"
              className="w-48 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-800"
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-2 p-4" role="status" aria-label="Loading documents">
            {[0, 1].map((i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />)}
          </div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <p className="mt-3 font-medium">
              {docs.length === 0 ? "No documents yet" : "No documents match your search"}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {docs.length === 0
                ? "Create one above, paste text, or import a .txt/.md file. Nothing leaves your device."
                : "Try a different title or clear the search field."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-700">
            {visible.map((doc) => {
              const status = statusOf(doc);
              return (
                <li key={doc.id} className="flex flex-wrap items-center gap-3 p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    {renamingId === doc.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          autoFocus
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void commitRename(doc);
                            if (e.key === "Escape") setRenamingId(null);
                          }}
                          aria-label="New document title"
                          className="w-full max-w-sm rounded border border-teal-500 bg-white px-2 py-1 text-sm dark:bg-slate-800"
                        />
                        <button type="button" onClick={() => void commitRename(doc)} aria-label="Save title"><Check className="h-4 w-4 text-teal-600" /></button>
                        <button type="button" onClick={() => setRenamingId(null)} aria-label="Cancel rename"><X className="h-4 w-4" /></button>
                      </div>
                    ) : (
                      <Link
                        to={`/app/workspace/${doc.id}`}
                        className="block truncate font-medium text-teal-700 hover:underline dark:text-teal-300"
                      >
                        {doc.title}
                      </Link>
                    )}
                    <p className="mt-0.5 text-xs text-slate-500">
                      {doc.text.length.toLocaleString()} chars · revision {doc.revision} · updated {formatWhen(doc.updatedAt)}
                    </p>
                  </div>
                  <Badge tone={status.tone}>{status.label}</Badge>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => { setRenamingId(doc.id); setRenameValue(doc.title); }} aria-label={`Rename ${doc.title}`}>
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span className="sr-only">Rename</span>
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void duplicate(doc)} aria-label={`Duplicate ${doc.title}`}>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span className="sr-only">Duplicate</span>
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(doc)} aria-label={`Delete ${doc.title}`}>
                      <Trash2 className="h-4 w-4 text-red-600" aria-hidden="true" />
                      <span className="sr-only">Delete</span>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-title">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900">
            <h2 id="delete-title" className="text-lg font-semibold">Delete this document?</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              <strong>{deleteTarget.title}</strong> and its local findings will be removed from this browser. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>Cancel</Button>
              <Button variant="danger" onClick={() => void confirmDelete()}>Delete document</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
