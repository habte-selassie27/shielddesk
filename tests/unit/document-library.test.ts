import { describe, it, expect } from "vitest";
import {
  privacyState, filterDocuments, sortDocuments, countWords, replaceAll, snapshotVersion, appendVersion,
  type VersionSnapshot,
} from "@/src/features/documentLibrary";
import type { StoredDocument } from "@/src/storage/indexeddb";
import type { Finding } from "@/src/domain/types";

const finding = (overrides: Partial<Finding> = {}): Finding => ({
  id: "f1", start: 0, end: 1, category: "email", replacement: "[EMAIL_1]",
  source: "rule", accepted: true, confidence: "high", reason: "test",
  severity: "high", ...overrides,
});

function doc(overrides: Partial<StoredDocument> = {}): StoredDocument {
  return {
    id: `doc_${Math.random().toString(36).slice(2)}`,
    title: "Vendor agreement",
    text: "Contact john@example.com",
    revision: 1,
    updatedAt: Date.now(),
    findings: [],
    ...overrides,
  };
}

describe("document library helpers (real state only)", () => {
  it("derives privacy state from findings", () => {
    expect(privacyState(doc({ text: "" })).state).toBe("empty");
    expect(privacyState(doc()).state).toBe("not_scanned");
    expect(privacyState(doc({ findings: [finding()] })).state).toBe("needs_review");
    expect(privacyState(doc({ findings: [finding({ accepted: false })] })).state).toBe("protected");
  });

  it("filters by view, search (title and content), favorites and collection", () => {
    const docs = [
      doc({ title: "Alpha", text: "public text" }),
      doc({ title: "Beta", text: "secret john@example.com", favorite: true, category: "Work" }),
    ];
    expect(filterDocuments(docs, "all", "john")).toHaveLength(1);
    expect(filterDocuments(docs, "favorites", "")).toHaveLength(1);
    expect(filterDocuments(docs, "all", "", "Work")).toHaveLength(1);
    expect(filterDocuments(docs, "needs_review", "")).toHaveLength(2);
  });

  it("keeps archived documents out of the library and visible in Archived", () => {
    const docs = [doc({ title: "Active" }), doc({ title: "Old", archived: true })];
    expect(filterDocuments(docs, "all", "").map((d) => d.title)).toEqual(["Active"]);
    expect(filterDocuments(docs, "archived", "").map((d) => d.title)).toEqual(["Old"]);
  });

  it("sorts by name and privacy", () => {
    const docs = [doc({ title: "Z", findings: [] }), doc({ title: "A", findings: [finding()] })];
    expect(sortDocuments(docs, "name")[0].title).toBe("A");
    expect(sortDocuments(docs, "privacy")[0].title).toBe("A");
  });

  it("counts words and replaces deterministically", () => {
    expect(countWords("one two  three")).toBe(3);
    const r = replaceAll("John john@x.com", "john", "[PERSON]", true);
    expect(r.count).toBe(1);
    expect(r.text).toBe("John [PERSON]@x.com");
    expect(replaceAll("abc", "", "x").count).toBe(0);
  });

  it("stores capped version snapshots without mutating the original", () => {
    const original = doc();
    const first = snapshotVersion(original);
    const versions = appendVersion(undefined, first);
    expect(versions).toHaveLength(1);
    const many = Array.from({ length: 25 }, (_, i) => ({ ...first, revision: i + 1 })) as VersionSnapshot[];
    expect(appendVersion(many, first)).toHaveLength(20);
    expect(original.text).toBe("Contact john@example.com");
  });
});
