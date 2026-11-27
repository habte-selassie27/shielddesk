// src/privacy/normalize.ts
// NFC normalization with an exact offset map back to the ORIGINAL UTF-16 string.
// Detectors run on the normalized form; every span is translated back before it
// is stored as a Finding, so user edits and redactions always address the source.

export interface NormalizedText {
  text: string;
  /** For normalized code unit i: original index of its grapheme start. */
  startOffsets: number[];
  /** For normalized code unit i: original index after its grapheme end. */
  endOffsets: number[];
  normalized: boolean;
}

export interface Span {
  start: number;
  end: number;
}

export function normalizeNfc(original: string): NormalizedText {
  const text = original.normalize("NFC");
  if (text === original) return { text, startOffsets: [], endOffsets: [], normalized: false };

  const startOffsets: number[] = [];
  const endOffsets: number[] = [];
  let normalized = "";
  // Segmenting by grapheme keeps combining marks attached to their base
  // character, which is what NFC composition actually changes.
  const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;
  if (segmenter) {
    for (const { segment, index } of segmenter.segment(original)) {
      const composed = segment.normalize("NFC");
      normalized += composed;
      for (let i = 0; i < composed.length; i++) {
        startOffsets.push(index);
        endOffsets.push(index + segment.length);
      }
    }
  } else {
    // Fallback: map every normalized code unit to the whole original string.
    for (let i = 0; i < text.length; i++) {
      startOffsets.push(0);
      endOffsets.push(original.length);
    }
  }
  return { text: normalized, startOffsets, endOffsets, normalized: true };
}

/** Translate a span from normalized coordinates back to the original document. */
export function mapSpanBack(normalized: NormalizedText, span: Span): Span {
  if (!normalized.normalized || span.end <= span.start) return span;
  const start = normalized.startOffsets[span.start];
  const last = normalized.endOffsets[span.end - 1];
  if (start === undefined || last === undefined) return span;
  return { start, end: Math.max(start, last) };
}
