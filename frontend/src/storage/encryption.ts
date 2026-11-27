// src/storage/encryption.ts
//
// Web Crypto encryption service. NO hardcoded secrets. Originals stay local;
// this only protects data AT REST on the device and in exported backups.
//
// Honest scope (do not claim more than this):
//  - AES-256-GCM authenticated encryption, unique random IV per encryption.
//  - A non-extractable per-device key (stored in IndexedDB by the caller).
//  - PBKDF2-SHA-256 key derivation for passphrase-protected backups.
//  - This does NOT protect against XSS, a compromised device, or a malicious
//    same-origin script. Encrypted-at-rest != safe against every attacker.
//
// No `any`. Pure + framework-free.

const ALG = "AES-GCM" as const;
const KEY_LENGTH = 256;
const IV_BYTES = 12; // 96-bit IV recommended for GCM
const SALT_BYTES = 16;
const PBKDF2_ITERATIONS = 310_000; // OWASP-ish for PBKDF2-SHA-256
const KDF_HASH = "SHA-256" as const;

export const ENCRYPTION_VERSION = 1 as const;
export const BACKUP_FORMAT_VERSION = 1 as const;
export const DEVICE_KEY_ID = "device-key-v1" as const;

/** A versioned, self-describing ciphertext envelope. base64 strings. */
export interface EncryptedPayload {
  version: number;
  alg: "AES-256-GCM";
  iv: string; // base64, unique per encryption
  ciphertext: string; // base64, includes GCM auth tag
}

/** A versioned, passphrase-protected backup archive. No plaintext inside. */
export interface BackupArchive {
  formatVersion: number;
  kdf: "PBKDF2";
  kdfHash: "SHA-256";
  kdfIterations: number;
  salt: string; // base64, random per backup
  encryption: EncryptedPayload;
  /** non-secret metadata, safe to inspect without the passphrase */
  meta: {
    createdAt: number;
    includesOriginals: boolean;
    counts: Record<string, number>;
    appVersion: string;
  };
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function subtle(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle) throw new Error("Web Crypto (crypto.subtle) is unavailable in this environment");
  return c.subtle;
}

function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  globalThis.crypto.getRandomValues(out);
  return out;
}

// ---- base64 (URL-safe not required; standard base64) ----
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ---- keys ----

/** Generate a non-extractable AES-256-GCM key for local at-rest encryption. */
export async function generateDeviceKey(): Promise<CryptoKey> {
  return subtle().generateKey({ name: ALG, length: KEY_LENGTH }, /* extractable */ false, ["encrypt", "decrypt"]);
}

/** Derive an AES-256-GCM key from a passphrase + salt (PBKDF2-SHA-256). */
export async function deriveKeyFromPassword(
  password: string,
  salt: Uint8Array,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  if (!password) throw new Error("password must not be empty");
  const baseKey = await subtle().importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: KDF_HASH },
    baseKey,
    { name: ALG, length: KEY_LENGTH },
    /* extractable */ false,
    ["encrypt", "decrypt"],
  );
}

// ---- string encryption (device key) ----

export async function encryptString(key: CryptoKey, plaintext: string): Promise<EncryptedPayload> {
  const iv = randomBytes(IV_BYTES);
  const ct = await subtle().encrypt({ name: ALG, iv: iv as BufferSource }, key, encoder.encode(plaintext));
  return {
    version: ENCRYPTION_VERSION,
    alg: "AES-256-GCM",
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ct)),
  };
}

export async function decryptString(key: CryptoKey, payload: EncryptedPayload): Promise<string> {
  if (payload.version !== ENCRYPTION_VERSION) throw new Error(`unsupported encryption version: ${payload.version}`);
  if (payload.alg !== "AES-256-GCM") throw new Error(`unsupported alg: ${payload.alg}`);
  const iv = base64ToBytes(payload.iv);
  const ct = base64ToBytes(payload.ciphertext);
  try {
    const pt = await subtle().decrypt({ name: ALG, iv: iv as BufferSource }, key, ct as BufferSource);
    return decoder.decode(pt);
  } catch {
    // GCM tag verification failed, or wrong key. Never leak why in detail.
    throw new Error("decryption_failed: integrity check failed or wrong key");
  }
}

// ---- backup archives (passphrase) ----

export interface BackupMetaInput {
  includesOriginals: boolean;
  counts: Record<string, number>;
  appVersion?: string;
  createdAt?: number;
}

/**
 * Encrypt arbitrary JSON-serializable data into a versioned backup archive
 * protected by a user passphrase. Random salt + random IV per call.
 */
export async function encryptBackup(
  password: string,
  data: unknown,
  meta: BackupMetaInput,
): Promise<BackupArchive> {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKeyFromPassword(password, salt, PBKDF2_ITERATIONS);
  const encryption = await encryptString(key, JSON.stringify(data ?? null));
  return {
    formatVersion: BACKUP_FORMAT_VERSION,
    kdf: "PBKDF2",
    kdfHash: KDF_HASH,
    kdfIterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    encryption,
    meta: {
      createdAt: meta.createdAt ?? Date.now(),
      includesOriginals: meta.includesOriginals,
      counts: meta.counts,
      appVersion: meta.appVersion ?? "shielddesk",
    },
  };
}

/** Verify + decrypt a backup archive. Throws on tampering / wrong password. */
export async function decryptBackup(password: string, archive: BackupArchive): Promise<unknown> {
  if (!archive || typeof archive !== "object") throw new Error("invalid backup archive");
  if (archive.formatVersion !== BACKUP_FORMAT_VERSION) {
    throw new Error(`unsupported backup formatVersion: ${String(archive.formatVersion)}`);
  }
  if (archive.kdf !== "PBKDF2" || archive.kdfHash !== KDF_HASH) throw new Error("unsupported backup KDF");
  const salt = base64ToBytes(archive.salt);
  const key = await deriveKeyFromPassword(password, salt, archive.kdfIterations);
  const json = await decryptString(key, archive.encryption); // GCM tag verifies integrity
  return JSON.parse(json) as unknown;
}

/** Cheap structural validation before attempting decryption. */
export function isBackupArchive(value: unknown): value is BackupArchive {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    v.formatVersion === BACKUP_FORMAT_VERSION &&
    v.kdf === "PBKDF2" &&
    v.kdfHash === KDF_HASH &&
    typeof v.kdfIterations === "number" &&
    typeof v.salt === "string" &&
    typeof v.encryption === "object" &&
    v.encryption !== null
  );
}
