// app/app/workspace/page.tsx
"use client";
import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle, Archive, ArchiveRestore, Check, Copy, Download, FileText, Folder, Grid2X2, LayoutList,
  Pencil, Plus, Search, ShieldCheck, Star, Trash2, UploadCloud, X,
} from "lucide-react";
import { Card, Badge } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { DocumentStore, type StoredDocument } from "@/src/storage/indexeddb";
import { EventAuditStore, auditDocumentCreated } from "@/src/features/audit";
import { DEMO_DOCUMENT_TITLE, makeDemoDocumentText } from "@/src/features/demo";
import {
  filterDocuments, privacyState, sortDocuments,
  type LibrarySort, type LibraryView,
} from "@/src/features/documentLibrary";

const VIEWS: Array<{ id: LibraryView; label: string; icon: React.ReactNode }> = [
  { id: "all", label: "All documents", icon: <FileText className="h-4 w-4" /> },
  { id: "recent", label: "Recent", icon: <LayoutList className="h-4 w-4" /> },
  { id: "favorites", label: "Favorites", icon: <Star className="h-4 w-4" /> },
  { id: "needs_review", label: "Needs review", icon: <AlertCircle className="h-4 w-4" /> },
  { id: "protected", label: "Protected", icon: <ShieldCheck className="h-4 w-4" /> },
  { id: "archived", label: "Archived", icon: <Archive className="h-4 w-4" /> },
];
const COLLECTIONS = ["Personal", "Work", "Projects"];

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

export default function WorkspacePage() {
  const navigate = useNavigate();
  const [docs, setDocs] = React.useState<StoredDocument[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [title, setTitle] = React.useState("");
  const [initialText, setInitialText] = React.useState("");
  const [view, setView] = React.useState<LibraryView>("all");
  const [collection, setCollection] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [sort, setSort] = React.useState<LibrarySort>("updated");
  const [layout, setLayout] = React.useState<"list" | "grid">("list");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [error, setError] = React.useState<string | null>(null);
  const [announce, setAnnounce] = React.useState("");
  const [dragging, setDragging] = React.useState(false);
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameValue, setRenameValue] = React.useState("");
  const [deleteTarget, setDeleteTarget] = React.useState<StoredDocument | null>(null);
  const [bulkDelete, setBulkDelete] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const refresh = React.useCallback(async () => {
    try {
      setDocs(await DocumentStore.list());
    } catch {
      setError("Local storage is unavailable. Documents cannot be saved on this device.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { void refresh(); }, [refresh]);

  const saveDoc = async (doc: StoredDocument): Promise<void> => {
    await DocumentStore.put(doc);
    await refresh();
  };

  const persistNew = async (text: string, t: string, cat?: string): Promise<StoredDocument> => {
    const doc: StoredDocument = {
      id: newId(),
      title: t.trim() || "Untitled document",
      text,
      revision: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      category: cat,
      findings: [],
      versions: [],
    };
    await saveDoc(doc);
    await EventAuditStore.append(auditDocumentCreated(doc.id));
    return doc;
  };

  const createDoc = async () => {
    setError(null);
    try {
      await persistNew(initialText, title, collection === "all" ? undefined : collection);
      setTitle("");
      setInitialText("");
      setAnnounce("Document created on this device.");
    } catch {
      setError("Could not create the document. Check available browser storage.");
    }
  };

  /** Synthetic demo document — the 90-second judge path starts here. */
  const loadSample = async () => {
    setError(null);
    try {
      const doc = await persistNew(makeDemoDocumentText(), DEMO_DOCUMENT_TITLE, undefined);
      setAnnounce("Synthetic sample loaded locally. Nothing left this device.");
      navigate(`/app/workspace/${doc.id}`);
    } catch {
      setError("Could not load the sample document.");
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const allowed = file.type.startsWith("text/") || /\.(txt|md|markdown)$/i.test(file.name);
    if (!allowed) { setError("Only text files (.txt, .md) can be imported."); return; }
    if (file.size > 2_000_000) { setError("That file is too large for this browser-only MVP (2 MB limit)."); return; }
    try {
      const text = await file.text();
      await persistNew(text, file.name.replace(/\.(txt|md|markdown)$/i, ""), collection === "all" ? undefined : collection);
      setAnnounce(`Imported ${file.name}. Nothing left this device.`);
    } catch {
      setError("Could not read that file.");
    }
  };

  const commitRename = async (doc: StoredDocument) => {
    const next = renameValue.trim();
    setRenamingId(null);
    if (!next || next === doc.title) return;
    await saveDoc({ ...doc, title: next, updatedAt: Date.now() });
    setAnnounce("Document renamed.");
  };

  const toggleFavorite = async (doc: StoredDocument) => {
    await saveDoc({ ...doc, favorite: !doc.favorite });
    setAnnounce(doc.favorite ? "Removed from favorites." : "Added to favorites.");
  };

  const toggleArchive = async (doc: StoredDocument) => {
    await saveDoc({ ...doc, archived: !doc.archived });
    setAnnounce(doc.archived ? "Document restored to the library." : "Document archived locally.");
  };

  const duplicate = async (doc: StoredDocument) => {
    await persistNew(doc.text, `Copy of ${doc.title}`, doc.category);
    setAnnounce("Document duplicated locally.");
  };

  const exportSelected = () => {
    const items = docs.filter((d) => selected.has(d.id));
    const payload = items.map((d) => ({
      id: d.id, title: d.title, revision: d.revision, updatedAt: d.updatedAt,
      category: d.category ?? null, text: d.text,
      findings: (d.findings ?? []).map((f) => ({ category: f.category, severity: f.severity, start: f.start, end: f.end })),
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "shielddesk-documents.json";
    a.click();
    URL.revokeObjectURL(url);
    setAnnounce(`Exported ${items.length} document(s) locally.`);
  };

  const doDelete = async (ids: string[]) => {
    for (const id of ids) await DocumentStore.delete(id);
    setSelected(new Set());
    setDeleteTarget(null);
    setBulkDelete(false);
    await refresh();
    setAnnounce(`${ids.length} document(s) deleted from this device.`);
  };

  const visible = sortDocuments(filterDocuments(docs, view, search, collection), sort);
  const reviewCount = docs.filter((d) => privacyState(d).state === "needs_review").length;
  const protectedCount = docs.filter((d) => privacyState(d).state === "protected").length;

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">My Workspace</h1>
          <p className="mt-1 text-sm text-slate-500">Manage and protect your documents — everything stays on this device.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="teal">{docs.length} documents</Badge>
          <Badge tone={reviewCount > 0 ? "amber" : "slate"}>{reviewCount} need review</Badge>
          <Badge tone="green">{protectedCount} protected</Badge>
        </div>
      </div>

      <div aria-live="polite" className="sr-only">{announce}</div>
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error" className="ml-auto"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[190px_minmax(0,1fr)]">
        <nav aria-label="Document libraries" className="space-y-4">
          <div>
            <p className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Workspace</p>
            <ul className="mt-1 space-y-0.5">
              {VIEWS.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => setView(v.id)}
                    aria-current={view === v.id ? "page" : undefined}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm ${view === v.id ? "bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
                  >
                    {v.icon}{v.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Collections</p>
            <ul className="mt-1 space-y-0.5">
              <li>
                <button
                  type="button"
                  onClick={() => setCollection("all")}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm ${collection === "all" ? "bg-slate-200 dark:bg-slate-700" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300"}`}
                >
                  <Folder className="h-4 w-4" /> All collections
                </button>
              </li>
              {COLLECTIONS.map((c) => (
                <li key={c}>
                  <button
                    type="button"
                    onClick={() => setCollection(c)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm ${collection === c ? "bg-slate-200 dark:bg-slate-700" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300"}`}
                  >
                    <Folder className="h-4 w-4" /> {c}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <div className="min-w-0 space-y-4">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-teal-600" aria-hidden="true" />
                <h2 className="font-semibold">Create or import</h2>
                <Badge tone="teal">Local storage</Badge>
              </div>
              <span className="text-xs text-slate-500">Nothing is uploaded.</span>
            </div>
            <div className="mt-3 grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Document title"
                  aria-label="Document title"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
                />
                <textarea
                  value={initialText}
                  onChange={(e) => setInitialText(e.target.value)}
                  rows={2}
                  placeholder="Paste text to start (optional)"
                  aria-label="Initial text (optional)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-600 dark:bg-slate-800"
                  autoComplete="off"
                  spellCheck={false}
                />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => void createDoc()}><FileText className="h-4 w-4" /> Create</Button>
                  <Button size="sm" variant="secondary" onClick={() => void loadSample()}>Load sample document</Button>
                </div>
              </div>
              <div
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); void importFile(e.dataTransfer.files?.[0]); }}
                className={`flex min-h-[108px] flex-col items-center justify-center rounded-lg border-2 border-dashed p-3 text-center text-sm ${dragging ? "border-teal-500 bg-teal-50 dark:bg-teal-950/30" : "border-slate-300 dark:border-slate-600"}`}
              >
                <UploadCloud className="h-5 w-5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <span className="mt-1 text-xs text-slate-500">Drop .txt / .md here</span>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".txt,.md,.markdown,text/plain,text/markdown"
                  className="sr-only"
                  aria-label="Choose a text file"
                  onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ""; }}
                />
                <Button size="sm" variant="ghost" className="mt-1" onClick={() => fileRef.current?.click()}>Choose file</Button>
              </div>
            </div>
          </Card>

          <Card className="p-0">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-700">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title or content"
                  aria-label="Search documents"
                  className="w-56 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2 text-sm dark:border-slate-600 dark:bg-slate-800"
                />
              </div>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as LibrarySort)}
                aria-label="Sort documents"
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-800"
              >
                <option value="updated">Recently modified</option>
                <option value="name">Name</option>
                <option value="privacy">Privacy status</option>
              </select>
              <div className="ml-auto flex items-center gap-1">
                <Button size="sm" variant={layout === "list" ? "secondary" : "ghost"} onClick={() => setLayout("list")} aria-label="List view"><LayoutList className="h-4 w-4" /></Button>
                <Button size="sm" variant={layout === "grid" ? "secondary" : "ghost"} onClick={() => setLayout("grid")} aria-label="Grid view"><Grid2X2 className="h-4 w-4" /></Button>
              </div>
            </div>

            {selected.size > 0 && (
              <div className="flex items-center gap-2 border-b border-teal-200 bg-teal-50 p-2 text-sm dark:border-teal-900 dark:bg-teal-950/30">
                <span>{selected.size} selected</span>
                <Button size="sm" variant="secondary" onClick={exportSelected}><Download className="h-4 w-4" /> Export</Button>
                <Button size="sm" variant="danger" onClick={() => setBulkDelete(true)}><Trash2 className="h-4 w-4" /> Delete</Button>
                <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
              </div>
            )}

            {loading ? (
              <div className="space-y-2 p-4" role="status">
                {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />)}
              </div>
            ) : visible.length === 0 ? (
              <div className="p-10 text-center">
                <FileText className="mx-auto h-8 w-8 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <p className="mt-3 font-medium">{docs.length === 0 ? "No documents yet" : "Nothing in this view"}</p>
                <p className="mt-1 text-sm text-slate-500">
                  {docs.length === 0 ? "Create a document or import a text file above." : "Try another filter, collection or search term."}
                </p>
              </div>
            ) : (
              <div className={layout === "grid" ? "grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3" : "divide-y divide-slate-200 dark:divide-slate-700"}>
                {visible.map((doc) => {
                  const p = privacyState(doc);
                  return (
                    <div key={doc.id} className={layout === "grid" ? "rounded-lg border border-slate-200 p-3 dark:border-slate-700" : "flex flex-wrap items-center gap-3 p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50"}>
                      <input
                        type="checkbox"
                        checked={selected.has(doc.id)}
                        onChange={() => toggleSelect(doc.id)}
                        aria-label={`Select ${doc.title}`}
                        className="h-4 w-4"
                      />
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
                              className="w-full max-w-xs rounded border border-teal-500 bg-white px-2 py-1 text-sm dark:bg-slate-800"
                            />
                            <button type="button" onClick={() => void commitRename(doc)} aria-label="Save title"><Check className="h-4 w-4 text-teal-600" /></button>
                            <button type="button" onClick={() => setRenamingId(null)} aria-label="Cancel rename"><X className="h-4 w-4" /></button>
                          </div>
                        ) : (
                          <Link to={`/app/workspace/${doc.id}`} className="block truncate font-medium text-teal-700 hover:underline dark:text-teal-300">
                            {doc.title}
                          </Link>
                        )}
                        <p className="mt-0.5 text-xs text-slate-500">
                          {doc.text.length.toLocaleString()} chars · rev {doc.revision} · {formatWhen(doc.updatedAt)}
                          {doc.category ? ` · ${doc.category}` : ""}
                        </p>
                      </div>
                      <Badge tone={p.state === "protected" ? "green" : p.state === "needs_review" ? "amber" : "slate"}>
                        {p.label}
                      </Badge>
                      <div className="flex items-center gap-0.5">
                        <Button size="sm" variant="ghost" onClick={() => void toggleFavorite(doc)} aria-label={doc.favorite ? "Remove favorite" : "Add favorite"}>
                          <Star className={`h-4 w-4 ${doc.favorite ? "fill-amber-400 text-amber-500" : ""}`} />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => { setRenamingId(doc.id); setRenameValue(doc.title); }} aria-label={`Rename ${doc.title}`}><Pencil className="h-4 w-4" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => void duplicate(doc)} aria-label={`Duplicate ${doc.title}`}><Copy className="h-4 w-4" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => void toggleArchive(doc)} aria-label={doc.archived ? `Restore ${doc.title}` : `Archive ${doc.title}`}>
                          {doc.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(doc)} aria-label={`Delete ${doc.title}`}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {(deleteTarget || bulkDelete) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-title">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900">
            <h2 id="delete-title" className="text-lg font-semibold">{bulkDelete ? "Delete selected documents?" : "Delete this document?"}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This removes the local copies and findings from this browser. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => { setDeleteTarget(null); setBulkDelete(false); }}>Cancel</Button>
              <Button variant="danger" onClick={() => void (bulkDelete ? doDelete([...selected]) : doDelete([deleteTarget!.id]))}>Delete</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
