// src/documents/extract.ts
// Local-only document text extraction. Files never leave the browser.

import workerSource from "pdfjs-dist/build/pdf.worker.min.mjs?url";

export interface ExtractedDocument {
  text: string;
  format: "txt" | "md" | "pdf" | "docx";
  pages?: number;
  warnings: string[];
}

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_TEXT_CHARS = 250_000;

export function formatFromFile(file: File): ExtractedDocument["format"] | null {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return "pdf";
  if (name.endsWith(".docx")) return "docx";
  if (name.endsWith(".md") || name.endsWith(".markdown")) return "md";
  if (name.endsWith(".txt") || file.type.startsWith("text/")) return "txt";
  return null;
}

async function extractPdf(buffer: ArrayBuffer): Promise<{ text: string; pages: number }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerSource;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/[ \t]+/g, " ")
      .trim();
    pages.push(text);
  }
  return { text: pages.join("\n\n"), pages: doc.numPages };
}

async function extractDocx(buffer: ArrayBuffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  return result.value;
}

export async function extractTextFromFile(file: File): Promise<ExtractedDocument> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("File is larger than the 20 MB local extraction limit.");
  }
  const format = formatFromFile(file);
  if (!format) {
    throw new Error("Unsupported file type. Use PDF, DOCX, TXT or Markdown.");
  }

  const warnings: string[] = [];
  let text = "";
  let pages: number | undefined;

  if (format === "pdf") {
    const parsed = await extractPdf(await file.arrayBuffer());
    text = parsed.text;
    pages = parsed.pages;
  } else if (format === "docx") {
    text = await extractDocx(await file.arrayBuffer());
  } else {
    text = await file.text();
  }

  if (!text.trim()) {
    throw new Error(
      format === "pdf"
        ? "No selectable text found. This PDF may be a scan; ShieldDesk does not run OCR."
        : "The file did not contain readable text.",
    );
  }

  if (text.length > MAX_TEXT_CHARS) {
    text = text.slice(0, MAX_TEXT_CHARS);
    warnings.push(`Text truncated to ${MAX_TEXT_CHARS.toLocaleString()} characters to bound local processing and model context.`);
  }
  if (format === "pdf") {
    warnings.push("PDF text was extracted locally with PDF.js. Complex layouts may lose table structure.");
  }

  return { text, format, pages, warnings };
}

export function downloadText(filename: string, content: string, mime = "text/plain"): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
