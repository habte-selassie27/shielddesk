// src/inference/capability.ts
// Honest capability reporting. VERIFIED: on-device web inference requires Chrome desktop
// 139+ with #prompt-api-for-gemini-nano-multimodal-input enabled, and availability is
// reported by Chrome's LanguageModel.availability().

import type { CapabilityStatus } from "@/src/domain/types";
import { getConfig } from "@/src/inference/config";
import { probeAppCheckStatus } from "@/src/inference/firebaseClient";

type Availability = "unavailable" | "downloadable" | "downloading" | "available";

interface LanguageModelLike {
  availability(): Promise<Availability>;
  create(options?: {
    monitor?: (listener: { addEventListener(type: string, cb: (event: { loaded: number }) => void): void }) => void;
  }): Promise<unknown>;
}

interface WithLanguageModel {
  LanguageModel?: LanguageModelLike;
}

function languageModel(): LanguageModelLike | undefined {
  if (typeof self === "undefined") return undefined;
  return (self as WithLanguageModel).LanguageModel;
}

function parseChromeVersion(): number | null {
  if (typeof navigator === "undefined") return null;
  const match = /Chrome\/(\d+)/.exec(navigator.userAgent);
  return match ? Number(match[1]) : null;
}

function statusForAvailability(availability: Availability): CapabilityStatus {
  switch (availability) {
    case "available":
      return { status: "supported", message: "On-device model is ready on this device.", checkedAt: Date.now() };
    case "downloading":
      return { status: "downloading", message: "The on-device model is downloading. Local-only runs are blocked until it is ready.", checkedAt: Date.now() };
    case "downloadable":
      return { status: "downloadable", message: "On-device model can be downloaded, but is not ready yet. Local-only runs are blocked.", checkedAt: Date.now() };
    default:
      return { status: "unavailable", message: "Local AI is unavailable. Rule-based scanning still works; local-only AI runs are blocked.", checkedAt: Date.now() };
  }
}

export async function probeLocalCapability(): Promise<CapabilityStatus> {
  if (typeof window === "undefined") {
    return { status: "unknown", message: "Capability check requires a browser.", checkedAt: Date.now() };
  }
  const version = parseChromeVersion();
  if (version !== null && version < 139) {
    return {
      status: "unavailable",
      message: `On-device inference requires Chrome 139+ (detected Chrome ${version}). Rule-based scanning still works.`,
      checkedAt: Date.now(),
    };
  }
  const lm = languageModel();
  if (!lm) {
    return {
      status: "unavailable",
      message: "This browser does not expose the Chrome Prompt API. Rule-based scanning still works; local-only AI runs are blocked.",
      checkedAt: Date.now(),
    };
  }
  try {
    return { ...statusForAvailability(await lm.availability()), apiPresent: true, browserMajor: version };
  } catch {
    return { status: "unknown", message: "The local model probe failed. Local-only runs are blocked.", checkedAt: Date.now() };
  }
}

/** Opt-in download of the on-device model. Never triggered automatically. */
export async function prepareLocalModel(onProgress?: (fraction: number) => void): Promise<CapabilityStatus> {
  const lm = languageModel();
  if (!lm) return probeCapability();
  try {
    await lm.create({
      monitor(listener) {
        listener.addEventListener("downloadprogress", (event) => onProgress?.(event.loaded));
      },
    });
  } catch {
    return probeCapability();
  }
  return probeCapability();
}

/** Full capability report: local model + App Check. No user data is sent. */
export async function probeCapability(): Promise<CapabilityStatus> {
  const local = await probeLocalCapability();
  let appCheck: CapabilityStatus["appCheck"] = "unknown";
  try {
    appCheck = await probeAppCheckStatus();
  } catch {
    appCheck = "unknown";
  }
  return { ...local, appCheck, cloud: typeof navigator !== "undefined" && navigator.onLine ? "reachable" : "unreachable" };
}

export function getChromeVersion(): number | null {
  return parseChromeVersion();
}

export function configuredLocalModelLabel(): string {
  return getConfig().localModelLabel;
}
