// app/app/workspace/page.tsx
"use client";
import * as React from "react";
import { Link } from "react-router-dom";
import { Card, Input, Label } from "@/src/components/ui/primitives";
import { Button } from "@/src/components/ui/Button";
import { DocumentStore, type StoredDocument } from "@/src/storage/indexeddb";
import { makeDemoDocumentText, DEMO_DOCUMENT_TITLE } from "@/src/features/demo";

function newId() {
  return `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function WorkspacePage() {
  const [docs, setDocs] = React.useState<StoredDocument[]>([]);
  const [title, setTitle] = React.useState("");
  const fileRef = React.useRef<HTMLInputElement>(null);

  const refresh = React.useCallback(() => {
    DocumentStore.list().then(setDocs).catch(() => setDocs([]));
  }, []);

  React.useEffect(() => {
    refresh();
  }, [refresh]);

  const createDoc = async (text = "", t = "Untitled document") => {
    const doc: StoredDocument = {
      id: newId(),
      title: t,
      text,
      revision: 1,
      updatedAt: Date.now(),
      findings: [],
    };
    await DocumentStore.put(doc);
    refresh();
  };

  const handleImport = async (file: File) => {
    const ok = file.type.startsWith("text/") || file.name.endsWith(".txt") || file.name.endsWith(".md");
    if (!ok) {
      alert("Only text-based files (.txt, .md) are supported for local upload.");
      return;
    }
    const text = await file.text();
    await createDoc(text, file.name);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      const text = await file.text();
      await createDoc(text, file.name);
    }
  };

  const handleDelete = async (id: string) => {
    await DocumentStore.delete(id);
    refresh();
  };

  const handleRename = async (doc: StoredDocument, newTitle: string) => {
    const updated = { ...doc, title: newTitle, updatedAt: Date.now() };
    await DocumentStore.put(updated);
    refresh();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Workspace</h1>
      <Card>
        <h2 className="font-semibold">Create document</h2>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Document title" aria-label="Document title" />
          <Button onClick={() => createDoc("", title || "Untitled document").then(() => setTitle(""))}>Create</Button>
        </div>
        <div className="mt-3">
          <Label>Import / drop text file (.txt, .md)</Label>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            className="mt-1 rounded-lg border border-dashed border-slate-300 p-3 text-center text-sm text-slate-500 dark:border-slate-600 dark:text-slate-400"
          >
            Drop file here or{" "}
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              className="inline-block max-w-full text-sm"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImport(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>
        <div className="mt-3">
          <Button variant="secondary" onClick={() => createDoc(makeDemoDocumentText(), DEMO_DOCUMENT_TITLE)}>
            Load sample document (synthetic)
          </Button>
        </div>
      </Card>
      <Card>
        <h2 className="font-semibold">Documents</h2>
        {docs.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No documents.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {docs.map((d) => (
              <li key={d.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                <div>
                  <Link to={`/app/workspace/${d.id}`} className="font-medium text-teal-700 hover:underline dark:text-teal-300">
                    {d.title}
                  </Link>
                  <div className="text-xs text-slate-400">{d.text.length} chars · rev {d.revision}</div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => {
                    const nt = prompt("New title", d.title);
                    if (nt) handleRename(d, nt);
                  }}>
                    Rename
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => handleDelete(d.id)}>
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

