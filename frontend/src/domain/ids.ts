// src/domain/ids.ts
// Client-generated identifiers. No server round-trip and no user data encoded.

export function newId(prefix: string): string {
  const uuid =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${uuid}`;
}

export function shortId(value: string | undefined, length = 8): string {
  if (!value) return "—";
  return value.length > length + 4 ? `${value.slice(0, length)}…${value.slice(-4)}` : value;
}
