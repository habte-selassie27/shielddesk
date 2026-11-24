// src/privacy/reidentify.ts
// Local-only mapping of placeholders back to originals. Never runs on a server.

export interface PlaceholderEntry {
  placeholder: string;
  original: string;
}

/**
 * Replace issued placeholders with their originals. Unknown placeholder-like
 * tokens are left untouched and reported so the UI can flag invented tokens.
 */
export function reidentify(
  response: string,
  map: PlaceholderEntry[],
): { text: string; unknownTokens: string[] } {
  let text = response;
  const issued = new Set(map.map((entry) => entry.placeholder));
  const unknownTokens: string[] = [];

  for (const { placeholder, original } of map) {
    text = text.split(placeholder).join(original);
  }

  const tokenPattern = /\[[A-Z]+_\d+\]/g;
  for (const match of text.matchAll(tokenPattern)) {
    if (!issued.has(match[0]) && !unknownTokens.includes(match[0])) unknownTokens.push(match[0]);
  }

  return { text, unknownTokens };
}
