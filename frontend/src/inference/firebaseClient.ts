// src/inference/firebaseClient.ts

import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getRemoteConfig, type RemoteConfig } from "firebase/remote-config";
import {
  CustomProvider,
  getToken,
  initializeAppCheck,
  ReCaptchaV3Provider,
  type AppCheck,
} from "firebase/app-check";

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  messagingSenderId?: string;
  storageBucket?: string;
  appCheckSiteKey?: string;
  appCheckDebugToken?: string;
}

function env(key: string): string | undefined {
  // Vite exposes import.meta.env; fall back to process.env for tests/node
  const meta = (import.meta as { env?: Record<string, string> }).env;
  if (meta && meta[key]) return meta[key];
  if (meta && meta[`VITE_${key.replace(/^NEXT_PUBLIC_/, "")}`]) return meta[`VITE_${key.replace(/^NEXT_PUBLIC_/, "")}`];
  if (typeof process !== "undefined" && process.env) {
    return process.env[key] ?? process.env[`VITE_${key.replace(/^NEXT_PUBLIC_/, "")}`];
  }
  return undefined;
}

export function readFirebaseConfig(): FirebaseConfig | null {
  const apiKey = env("NEXT_PUBLIC_FIREBASE_API_KEY") ?? env("VITE_FIREBASE_API_KEY");
  const authDomain = env("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN") ?? env("VITE_FIREBASE_AUTH_DOMAIN");
  const projectId = env("NEXT_PUBLIC_FIREBASE_PROJECT_ID") ?? env("VITE_FIREBASE_PROJECT_ID");
  const appId = env("NEXT_PUBLIC_FIREBASE_APP_ID") ?? env("VITE_FIREBASE_APP_ID");
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    messagingSenderId: env("NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID") ?? env("VITE_FIREBASE_MESSAGING_SENDER_ID"),
    storageBucket: env("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET") ?? env("VITE_FIREBASE_STORAGE_BUCKET"),
    appCheckSiteKey:
      env("VITE_APPCHECK_SITE_KEY") ??
      env("VITE_FIREBASE_APP_CHECK_SITE_KEY") ??
      env("NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY"),
    appCheckDebugToken: env("VITE_APPCHECK_DEBUG_TOKEN"),
  };
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let firestoreInstance: Firestore | null = null;
let remoteConfigInstance: RemoteConfig | null = null;
let appCheckInstance: AppCheck | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  const cfg = readFirebaseConfig();
  if (!cfg) return null;
  if (appInstance) return appInstance;
  if (getApps().length) {
    appInstance = getApps()[0];
    return appInstance;
  }
  appInstance = initializeApp(cfg);
  return appInstance;
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (authInstance) return authInstance;
  authInstance = getAuth(app);
  return authInstance;
}

export function getFirebaseFirestore(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (firestoreInstance) return firestoreInstance;
  firestoreInstance = getFirestore(app);
  return firestoreInstance;
}

export function getFirebaseRemoteConfig(): RemoteConfig | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (remoteConfigInstance) return remoteConfigInstance;
  remoteConfigInstance = getRemoteConfig(app);
  return remoteConfigInstance;
}

/** Dev only: a registered debug token, or "true" to have the SDK generate one. */
function debugModeEnabled(): boolean {
  const meta = (import.meta as { env?: { DEV?: boolean; MODE?: string } }).env;
  return Boolean(meta?.DEV && meta?.MODE !== "test");
}

export function initAppCheck(): AppCheck | null {
  const app = getFirebaseApp();
  const cfg = readFirebaseConfig();
  if (!app || !cfg) return null;
  if (appCheckInstance) return appCheckInstance;

  const useDebug = debugModeEnabled() && Boolean(cfg.appCheckDebugToken);
  if (useDebug) {
    // MUST be set before initializeAppCheck. "true" auto-generates a token that
    // the SDK logs to the browser console for registration in Firebase console.
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      cfg.appCheckDebugToken === "true" ? true : cfg.appCheckDebugToken;
  }

  // Production uses the registered reCAPTCHA site key. Local dev uses the debug
  // provider; the CustomProvider is never consulted while debug mode is active.
  const provider = cfg.appCheckSiteKey
    ? new ReCaptchaV3Provider(cfg.appCheckSiteKey)
    : useDebug
      ? new CustomProvider({
          getToken: async () => {
            throw new Error("app_check_debug_token_required");
          },
        })
      : null;
  if (!provider) return null;

  try {
    appCheckInstance = initializeAppCheck(app, {
      provider,
      isTokenAutoRefreshEnabled: true,
    });
    return appCheckInstance;
  } catch {
    return null;
  }
}

/**
 * Report whether an App Check token can be acquired. NEVER expose the token.
 * Cached briefly: capability is checked from the shell, Settings and focus events,
 * and an unregistered debug token would otherwise produce a 403 on every check.
 */
let appCheckProbe: { at: number; value: "token_ok" | "token_failed" | "unknown" } | null = null;

/** Call after the user registers a new debug token so the next check is live. */
export function clearAppCheckProbe(): void {
  appCheckProbe = null;
}

let appCheckProbeInFlight: Promise<"token_ok" | "token_failed" | "unknown"> | null = null;

export async function probeAppCheckStatus(): Promise<"token_ok" | "token_failed" | "unknown"> {
  if (appCheckProbe && Date.now() - appCheckProbe.at < 30_000) return appCheckProbe.value;
  if (appCheckProbeInFlight) return appCheckProbeInFlight;
  appCheckProbeInFlight = (async () => {
    const ac = initAppCheck();
    if (!ac) return "unknown" as const;
    try {
      const result = await getToken(ac, false);
      return result.token ? "token_ok" as const : "token_failed" as const;
    } catch {
      return "token_failed" as const;
    }
  })();
  try {
    const value = await appCheckProbeInFlight;
    appCheckProbe = { at: Date.now(), value };
    return value;
  } finally {
    appCheckProbeInFlight = null;
  }
}
