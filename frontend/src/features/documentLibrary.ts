// src/features/documentLibrary.ts
// Pure helpers for the document library and editor. No Firebase, no storage access.

import type { StoredDocument } from "@/src/storage/indexeddb";

export type LibraryView = "all" | "recent" | "favorites" | "needs_review" | "protected" | "archived";
export type LibrarySort = "updated" | "name" | "privacy";

export interface PrivacyState {
  state: "empty" | "not_scanned" | "needs_review" | "protected";
  findings: number;
  high: number;
  label: string;
}

/** All statuses come from real document state — never from demo constants. */
export function privacyState(doc: StoredDocument): PrivacyState {
  const list = doc.findings ?? [];
  if (!doc.text.trim()) return { state: "empty", findings: 0, high: 0, label: "Empty" };
  if (list.length === 0) return { state: "not_scanned", findings: 0, high: 0, label: "Not scanned" };
  const high = list.filter((f) => f.severity === "high" || f.severity === "critical").length;
  const unresolved = list.filter((f) => f.accepted).length;
  if (unresolved > 0) return { state: "needs_review", findings: list.length, high, label: `${unresolved} to protect` };
  return { state: "protected", findings: list.length, high, label: "Reviewed" };
}

export function filterDocuments(
  docs: StoredDocument[],
  view: LibraryView,
  search: string,
  collection?: string,
): StoredDocument[] {
  const q = search.trim().toLowerCase();
  let out = view === "archived" ? docs : docs.filter((d) => !d.archived);
  if (collection && collection !== "all") out = out.filter((d) => d.category === collection);
  if (q) out = out.filter((d) => d.title.toLowerCase().includes(q) || d.text.toLowerCase().includes(q));
  const dayAgo = Date.now() - 86_400_000;
  switch (view) {
    case "recent": return out.filter((d) => d.updatedAt >= dayAgo);
    case "favorites": return out.filter((d) => d.favorite === true);
    case "needs_review": return out.filter((d) => privacyState(d).state === "needs_review" || privacyState(d).state === "not_scanned");
    case "protected": return out.filter((d) => privacyState(d).state === "protected");
    case "archived": return out.filter((d) => d.archived === true);
    default: return out;
  }
}

export function sortDocuments(docs: StoredDocument[], sort: LibrarySort): StoredDocument[] {
  const rank = { needs_review: 0, not_scanned: 1, protected: 2, empty: 3 };
  return [...docs].sort((a, b) => {
    if (sort === "name") return a.title.localeCompare(b.title);
    if (sort === "privacy") return rank[privacyState(a).state] - rank[privacyState(b).state] || b.updatedAt - a.updatedAt;
    return b.updatedAt - a.updatedAt;
  });
}

export function countWords(text: string): number {
  const words = text.trim().match(/\S+/g);
  return words ? words.length : 0;
}

/** Deterministic find/replace over the exact string; returns the replaced count. */
export function replaceAll(text: string, find: string, replacement: string, caseSensitive = false): { text: string; count: number } {
  if (!find) return { text, count: 0 };
  const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const flags = caseSensitive ? "g" : "gi";
  const re = new RegExp(escaped, flags);
  const count = (text.match(re) ?? []).length;
  return { text: text.replace(re, replacement.replace(/\$/g, "$$$$")), count };
}

export interface VersionSnapshot {
  revision: number;
  /** Older stored snapshots may not carry a title. */
  title?: string;
  text: string;
  savedAt: number;
}

export function snapshotVersion(doc: StoredDocument): VersionSnapshot {
  return { revision: doc.revision, title: doc.title, text: doc.text, savedAt: doc.updatedAt };
}

/** Keep at most 20 snapshots; newest first. Original text is never modified. */
export function appendVersion(versions: VersionSnapshot[] | undefined, next: VersionSnapshot): VersionSnapshot[] {
  const withoutDuplicate = (versions ?? []).filter((v) => v.revision !== next.revision);
  return [next, ...withoutDuplicate].slice(0, 20);
}
