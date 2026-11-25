// backend/src/middleware/auth.ts
// Real token verification with the Firebase Admin SDK. Marked VERIFY in the spec;
// confirmed against the installed firebase-admin@13 API:
//   getAuth().verifyIdToken(token) -> { uid }
//   getAppCheck().verifyToken(token) -> { appCheckToken: { ... } }
// Fail closed: if enforcement is on but credentials are missing, the server refuses to start.

import { cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getAppCheck } from "firebase-admin/app-check";
import type { NextFunction, Request, Response } from "express";
import { adminCredentials, config } from "../config";

let adminApp: App | null = null;

export function initAdmin(): App | null {
  if (adminApp) return adminApp;
  const creds = adminCredentials();
  if (!creds) return null;
  adminApp = getApps().length
    ? getApp()
    : initializeApp({ credential: cert(creds), projectId: creds.projectId });
  return adminApp;
}

/** Fail fast at boot when enforcement is enabled but verification cannot work. */
export function assertAuthConfigured(): void {
  if (!config.requireAuth && !config.requireAppCheck) return;
  if (!initAdmin()) {
    throw new Error(
      "Backend auth/App Check enforcement is on but Firebase Admin credentials are missing. " +
      "Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY, or disable enforcement.",
    );
  }
}

function bearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== "string") return null;
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1] : null;
}

/** Verify a Firebase ID token. Never echoes the token or its payload to the client. */
export async function requireFirebaseAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!config.requireAuth) {
    req.uid = "anonymous";
    next();
    return;
  }
  const token = bearer(req);
  if (!token) {
    res.status(401).json({ ok: false, error: "app_check_failed" });
    return;
  }
  try {
    const decoded = await getAuth(initAdmin() ?? undefined).verifyIdToken(token);
    req.uid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ ok: false, error: "app_check_failed" });
  }
}

/** Verify an App Check token from the X-Firebase-AppCheck header. */
export async function requireAppCheck(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!config.requireAppCheck) {
    next();
    return;
  }
  const header = req.headers["x-firebase-appcheck"];
  const token = typeof header === "string" ? header : null;
  if (!token) {
    res.status(403).json({ ok: false, error: "app_check_failed" });
    return;
  }
  try {
    await getAppCheck(initAdmin() ?? undefined).verifyToken(token);
    next();
  } catch {
    res.status(403).json({ ok: false, error: "app_check_failed" });
  }
}
