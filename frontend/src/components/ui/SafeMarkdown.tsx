// components/ui/SafeMarkdown.tsx
// Model output is untrusted text. Render a restricted markdown subset after sanitising (UI.md §17.5).

import * as React from "react";
import DOMPurify from "dompurify";
import { marked } from "marked";

export function SafeMarkdown({ text }: { text: string }) {
  const html = React.useMemo(() => {
    const raw = marked.parse(text, { async: false }) as string;
    return DOMPurify.sanitize(raw, {
      ALLOWED_TAGS: ["p", "br", "strong", "em", "h1", "h2", "h3", "h4", "ul", "ol", "li", "code", "pre", "blockquote", "hr"],
      ALLOWED_ATTR: [],
    });
  }, [text]);

  return (
    <div
      className="prose prose-sm mt-2 max-w-none text-sm dark:prose-invert [&_code]:rounded [&_code]:bg-slate-200 [&_code]:px-1 dark:[&_code]:bg-slate-700"
      data-testid="analysis-result"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
