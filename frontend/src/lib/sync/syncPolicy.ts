// src/lib/sync/syncPolicy.ts
// Cloud synchronization is OFF by default. No record leaves the device until the
// user explicitly enables it. Privacy gates are never controlled remotely.

import { SettingsStore } from "@/src/storage/indexeddb";
import { SYNC_SETTINGS_KEY, SYNC_DESTINATIONS_KEY } from "./types";
import { getConfig } from "@/src/inference/config";

export async function isSyncEnabled(): Promise<boolean> {
  const stored = await SettingsStore.get<boolean>(SYNC_SETTINGS_KEY);
  return stored === true;
}

export async function setSyncEnabled(enabled: boolean): Promise<void> {
  await SettingsStore.set(SYNC_SETTINGS_KEY, enabled);
}

export async function getSyncDestinations(): Promise<Array<"firestore" | "postgres">> {
  const stored = await SettingsStore.get<Array<"firestore" | "postgres">>(SYNC_DESTINATIONS_KEY);
  const requested: Array<"firestore" | "postgres"> = Array.isArray(stored) && stored.length > 0 ? stored : ["firestore", "postgres"];
  const cfg = getConfig();
  return requested.filter((destination) => destination !== "postgres" || cfg.enableBackend);
}

export async function setSyncDestinations(destinations: Array<"firestore" | "postgres">): Promise<void> {
  await SettingsStore.set(SYNC_DESTINATIONS_KEY, destinations);
}
