// src/inference/firebaseClient.ts

import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getRemoteConfig, type RemoteConfig } from "firebase/remote-config";
import { getToken, initializeAppCheck, ReCaptchaV3Provider, type AppCheck } from "firebase/app-check";

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  messagingSenderId?: string;
  storageBucket?: string;
  appCheckSiteKey?: string;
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

export function initAppCheck(): AppCheck | null {
  const app = getFirebaseApp();
  const cfg = readFirebaseConfig();
  if (!app || !cfg?.appCheckSiteKey) return null;
  if (appCheckInstance) return appCheckInstance;
  try {
    // Debug token must be set before initialization, on localhost only.
    const debugToken = env("VITE_APPCHECK_DEBUG_TOKEN");
    if (import.meta.env?.DEV && debugToken) {
      (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
    }
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(cfg.appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
    return appCheckInstance;
  } catch {
    return null;
  }
}

/** Report whether an App Check token can be acquired. NEVER expose the token. */
export async function probeAppCheckStatus(): Promise<"token_ok" | "token_failed" | "unknown"> {
  const ac = initAppCheck();
  if (!ac) return "unknown";
  try {
    const result = await getToken(ac, false);
    return result.token ? "token_ok" : "token_failed";
  } catch {
    return "token_failed";
  }
}
