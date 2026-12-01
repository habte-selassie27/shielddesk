// backend/src/config.ts
// Environment parsing. Only metadata is ever accepted by this server.

const str = (key: string, fallback = ""): string => (process.env[key] ?? fallback).trim();
const num = (key: string, fallback: number): number => {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const bool = (key: string, fallback: boolean): boolean => {
  const raw = process.env[key];
  if (!raw) return fallback;
  return raw === "true" || raw === "1";
};

export const config = {
  port: num("PORT", 4000),
  /** Trailing slashes are stripped: the browser compares Origin byte for byte. */
  corsOrigin: str("CORS_ORIGIN", "http://localhost:3000").replace(/\/+$/, ""),
  /** When enabled, every API call must present a verified Firebase ID token. */
  requireAuth: bool("BACKEND_REQUIRE_AUTH", true),
  /** When enabled, every API call must present a verified App Check token. */
  requireAppCheck: bool("BACKEND_REQUIRE_APP_CHECK", true),
  rateLimitPerMinute: num("RATE_LIMIT_PER_MINUTE", 60),
  firebase: {
    projectId: str("FIREBASE_PROJECT_ID"),
    clientEmail: str("FIREBASE_CLIENT_EMAIL"),
    /** May contain literal \n in a single-line env value. */
    privateKey: str("FIREBASE_PRIVATE_KEY").replace(/\\n/g, "\n"),
  },
};

export function adminCredentials(): { projectId: string; clientEmail: string; privateKey: string } | null {
  const { projectId, clientEmail, privateKey } = config.firebase;
  return projectId && clientEmail && privateKey ? { projectId, clientEmail, privateKey } : null;
}
