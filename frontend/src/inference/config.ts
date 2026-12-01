// src/inference/config.ts
// Runtime configuration. Model identifiers are NEVER hard-coded in feature code (INV-25).
// Remote Config values override in-code defaults when available; every key has a default
// so the app works when the fetch fails.

import { fetchAndActivate, getValue } from "firebase/remote-config";
import { getFirebaseRemoteConfig } from "@/src/inference/firebaseClient";
import type { InferenceModeId, TaskType } from "@/src/domain/types";

export interface AppConfig {
  /** Cloud model id. Empty string means "use the Firebase AI Logic SDK default". */
  cloudModel: string;
  localModelLabel: string;
  approvalTtlMs: number;
  maxPayloadChars: number;
  maxLocalChars: number;
  demoModeDefault: boolean;
  enableBackend: boolean;
  /** Base URL for the optional metadata backend (approval verification). */
  backendUrl: string;
  enablePlayground: boolean;
  enableLocalAiScan: boolean;
  bannerMessage: string;
  /** Emergency brake: block every mode that can reach the cloud (INV-21). */
  killCloudRuns: boolean;
  cloudTimeoutMs: number;
  localSuggestTimeoutMs: number;
  localSummaryTimeoutMs: number;
  playgroundTimeoutMs: number;
  capabilityPingTimeoutMs: number;
  localModelInitTimeoutMs: number;
  /** Where the current values came from, shown in Settings. */
  source: "defaults" | "remote";
  lastFetchAt: number | null;
}

/** Display-only fallback. The actual model id always comes from config or the SDK. */
export const DEFAULT_CLOUD_MODEL_LABEL = "SDK default (gemini-3.5-flash-lite)";

const DEFAULTS: AppConfig = {
  cloudModel: "",
  localModelLabel: "On-device model (Chrome Prompt API)",
  approvalTtlMs: 10 * 60 * 1000,
  maxPayloadChars: 24_000,
  maxLocalChars: 8_000,
  demoModeDefault: false,
  enableBackend: false,
  backendUrl: "http://localhost:4000",
  enablePlayground: true,
  enableLocalAiScan: true,
  bannerMessage: "",
  killCloudRuns: false,
  cloudTimeoutMs: 45_000,
  localSuggestTimeoutMs: 20_000,
  localSummaryTimeoutMs: 30_000,
  playgroundTimeoutMs: 30_000,
  capabilityPingTimeoutMs: 8_000,
  localModelInitTimeoutMs: 60_000,
  source: "defaults",
  lastFetchAt: null,
};

function readEnv(key: string): string | undefined {
  const meta = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const fromMeta = meta?.[key];
  if (fromMeta) return fromMeta;
  if (typeof process !== "undefined" && process.env) return process.env[key];
  return undefined;
}

function numberFromEnv(key: string, fallback: number): number {
  const raw = readEnv(key);
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function boolFromEnv(key: string, fallback: boolean): boolean {
  const raw = readEnv(key);
  if (raw === undefined || raw === "") return fallback;
  return raw === "true" || raw === "1";
}

let cached: AppConfig | null = null;

/** Configuration used at inference time. Never import a model name from here into a component. */
export function getConfig(): AppConfig {
  if (cached) return cached;
  cached = {
    ...DEFAULTS,
    cloudModel: (readEnv("VITE_CLOUD_MODEL") ?? "").trim(),
    localModelLabel: (readEnv("VITE_LOCAL_MODEL_LABEL") ?? DEFAULTS.localModelLabel).trim(),
    approvalTtlMs: numberFromEnv("VITE_APPROVAL_TTL_SECONDS", 600) * 1000,
    maxPayloadChars: numberFromEnv("VITE_MAX_PAYLOAD_CHARS", 24_000),
    maxLocalChars: numberFromEnv("VITE_MAX_LOCAL_CHARS", 8_000),
    demoModeDefault: boolFromEnv("VITE_DEMO_MODE_DEFAULT", false),
    enableBackend: boolFromEnv("VITE_ENABLE_BACKEND", false),
    backendUrl: (readEnv("VITE_BACKEND_URL") ?? "http://localhost:4000").trim(),
    enablePlayground: boolFromEnv("VITE_ENABLE_PLAYGROUND", true),
    enableLocalAiScan: boolFromEnv("VITE_ENABLE_LOCAL_AI_SCAN", true),
    killCloudRuns: boolFromEnv("VITE_KILL_CLOUD_RUNS", false),
    cloudTimeoutMs: numberFromEnv("VITE_CLOUD_TIMEOUT_MS", 45_000),
    localSuggestTimeoutMs: numberFromEnv("VITE_LOCAL_SUGGEST_TIMEOUT_MS", 20_000),
    localSummaryTimeoutMs: numberFromEnv("VITE_LOCAL_SUMMARY_TIMEOUT_MS", 30_000),
    playgroundTimeoutMs: numberFromEnv("VITE_PLAYGROUND_TIMEOUT_MS", 30_000),
    capabilityPingTimeoutMs: numberFromEnv("VITE_CAPABILITY_PING_TIMEOUT_MS", 8_000),
    localModelInitTimeoutMs: numberFromEnv("VITE_LOCAL_MODEL_INIT_TIMEOUT_MS", 60_000),
  };
  return cached;
}

/**
 * Request budget by task. `local_summary` is a longer, user-facing on-device
 * generation; `local_scan_assist` is a short structured JSON extraction. Both
 * stay on-device (INV-20) but they must not share one timeout: a slow first-use
 * model load was being reported as a failed local summary at the scan budget.
 */
export function timeoutForTask(task: TaskType, mode: InferenceModeId): number {
  const cfg = getConfig();
  if (mode === "only_on_device") {
    return task === "local_summary" ? cfg.localSummaryTimeoutMs : cfg.localSuggestTimeoutMs;
  }
  if (mode === "only_in_cloud") return cfg.cloudTimeoutMs;
  return cfg.playgroundTimeoutMs;
}

/** Replace config values from Remote Config (or a test). Missing keys keep their current value. */
export function applyConfigOverrides(overrides: Partial<AppConfig>): AppConfig {
  cached = { ...getConfig(), ...overrides };
  return cached;
}

/** Reset the cache. Used in tests and after a Remote Config refresh. */
export function resetConfig(): void {
  cached = null;
}

/**
 * Fetch Remote Config values when Firebase is configured. Called from the shell on
 * startup; failures are swallowed because in-code defaults are authoritative.
 */
export async function refreshRemoteConfig(): Promise<AppConfig> {
  try {
    const rc = getFirebaseRemoteConfig();
    if (!rc) return getConfig();
    await fetchAndActivate(rc);
    const str = (key: string) => getValue(rc, key).asString();
    const num = (key: string, fallback: number) => {
      const raw = str(key);
      const parsed = Number(raw);
      return raw && Number.isFinite(parsed) ? parsed : fallback;
    };
    const bool = (key: string, fallback: boolean) => {
      const raw = str(key);
      return raw === "" ? fallback : raw === "true";
    };
    // Fail closed: an unparseable kill switch must never turn inference back on.
    const killRaw = str("kill_cloud_runs");
    const killCloudRuns = killRaw === "" ? false : killRaw === "true";
    const current = getConfig();
    return applyConfigOverrides({
      cloudModel: str("cloud_model") || current.cloudModel,
      approvalTtlMs: num("approval_ttl_seconds", current.approvalTtlMs / 1000) * 1000,
      maxPayloadChars: num("max_payload_chars", current.maxPayloadChars),
      maxLocalChars: num("max_local_chars", current.maxLocalChars),
      enablePlayground: bool("enable_playground", current.enablePlayground),
      enableLocalAiScan: bool("enable_local_ai_scan", current.enableLocalAiScan),
      bannerMessage: str("banner_message"),
      killCloudRuns,
      source: "remote",
      lastFetchAt: Date.now(),
    });
  } catch {
    // Remote Config is optional. Never surface a config failure as an AI error.
    return getConfig();
  }
}
