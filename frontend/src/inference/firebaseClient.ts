// src/inference/firebaseClient.ts

import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getRemoteConfig, type RemoteConfig } from "firebase/remote-config";
import {
  CustomProvider,
  getLimitedUseToken,
  getToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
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
  /** 'enterprise' (default, Fraud Defense) or 'v3' (legacy reCAPTCHA). */
  appCheckProvider?: string;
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
    appCheckProvider: env("VITE_APPCHECK_PROVIDER"),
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

export type AppCheckProviderKind = "recaptcha" | "debug" | "none";

export interface AppCheckPlan {
  provider: AppCheckProviderKind;
  /** Value assigned to self.FIREBASE_APPCHECK_DEBUG_TOKEN when provider === "debug". */
  debugToken?: string | true;
  reason: string;
}

/**
 * Pure provider decision, extracted so the production/hosted case is testable.
 *
 * A *pinned* UUID (anything other than the literal "true") is honoured in every
 * build: it must be registered in the Firebase console for this project first,
 * so it identifies the project rather than acting as a secret. That lets the
 * hosted demo run without shipping a reCAPTCHA key.
 *
 * The literal "true" means "let the SDK auto-generate one" and is therefore
 * restricted to `vite dev`. In a production build it would mint an unregistered
 * UUID per visitor and every cloud call would fail with 401.
 */
export function planAppCheck(args: {
  siteKey?: string;
  debugToken?: string;
  isDev: boolean;
  isTest: boolean;
}): AppCheckPlan {
  if (args.isTest) return { provider: "none", reason: "test mode disables App Check" };
  if (args.siteKey) return { provider: "recaptcha", reason: "reCAPTCHA v3 site key configured" };
  if (!args.debugToken) return { provider: "none", reason: "no App Check credential configured" };
  if (args.debugToken === "true") {
    return args.isDev
      ? { provider: "debug", debugToken: true, reason: "dev auto-generated debug token" }
      : { provider: "none", reason: "auto-generated debug tokens are dev-only" };
  }
  return { provider: "debug", debugToken: args.debugToken, reason: "pinned registered debug token" };
}

function runtimeEnv(): { isDev: boolean; isTest: boolean } {
  const meta = (import.meta as { env?: { DEV?: boolean; MODE?: string } }).env;
  return { isDev: Boolean(meta?.DEV), isTest: meta?.MODE === "test" };
}

function currentAppCheckPlan(): AppCheckPlan {
  const cfg = readFirebaseConfig();
  const { isDev, isTest } = runtimeEnv();
  return planAppCheck({
    siteKey: cfg?.appCheckSiteKey,
    debugToken: cfg?.appCheckDebugToken,
    isDev,
    isTest,
  });
}

/** True when App Check has a usable provider configured (site key or pinned token). */
export function isAppCheckConfigured(): boolean {
  return currentAppCheckPlan().provider !== "none";
}

/** Which credential the app is actually using (diagnostic only, never a secret). */
export function getAppCheckPlan(): AppCheckPlan {
  return currentAppCheckPlan();
}

/**
 * Decode the *locally minted* App Check token's claims for the spike diagnostic.
 * The token itself is never displayed, logged or stored.
 */
export async function getAppCheckTokenClaims(): Promise<Record<string, unknown> | null> {
  const ac = initAppCheck();
  if (!ac) return null;
  try {
    const { token } = await getToken(ac, true);
    const segment = token.split(".")[1];
    if (!segment) return null;
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const parsed: unknown = JSON.parse(atob(normalized));
    return typeof parsed === "object" && parsed !== null ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export function initAppCheck(): AppCheck | null {
  const app = getFirebaseApp();
  const cfg = readFirebaseConfig();
  if (!app || !cfg) return null;
  if (appCheckInstance) return appCheckInstance;

  const plan = currentAppCheckPlan();
  if (plan.provider === "none") return null;

  if (plan.provider === "debug") {
    // MUST be set before initializeAppCheck. In debug mode the SDK returns from
    // getToken() before consulting the provider, so the placeholder below is
    // never called.
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      plan.debugToken ?? true;
  }

  const provider = plan.provider === "recaptcha" && cfg.appCheckSiteKey
    ? cfg.appCheckProvider === "v3"
      ? new ReCaptchaV3Provider(cfg.appCheckSiteKey)
      : new ReCaptchaEnterpriseProvider(cfg.appCheckSiteKey)
    : new CustomProvider({
        getToken: async () => {
          throw new Error("app_check_debug_token_required");
        },
      });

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

/**
 * Mint the credential a dispatch will actually send.
 *
 * With App Check replay protection enforced for Firebase AI Logic, a session
 * token mints fine but the proxy rejects it, so a session-token probe reports a
 * misleading `token_ok` while every cloud run fails. Limited-use tokens are
 * single-use, but the SDK mints a fresh one per request, so spending one on a
 * probe is harmless. Falls back to a session token if the SDK lacks the API.
 */
export async function mintProbeToken(ac: AppCheck) {
  return typeof getLimitedUseToken === "function"
    ? getLimitedUseToken(ac)
    : getToken(ac, false);
}

export async function probeAppCheckStatus(forceRefresh = false): Promise<"token_ok" | "token_failed" | "unknown"> {
  // Dispatch uses forceRefresh=true: a cached 30-second "ok" is not evidence
  // that THIS cloud call carries a valid token.
  if (!forceRefresh && appCheckProbe && Date.now() - appCheckProbe.at < 30_000) return appCheckProbe.value;
  if (appCheckProbeInFlight) return appCheckProbeInFlight;
  appCheckProbeInFlight = (async () => {
    const ac = initAppCheck();
    if (!ac) return "unknown" as const;
    try {
      const result = await mintProbeToken(ac);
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
