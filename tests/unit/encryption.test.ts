import { describe, it, expect } from "vitest";
import {
  generateDeviceKey,
  encryptString,
  decryptString,
  deriveKeyFromPassword,
  encryptBackup,
  decryptBackup,
  isBackupArchive,
  base64ToBytes,
  bytesToBase64,
  ENCRYPTION_VERSION,
  BACKUP_FORMAT_VERSION,
} from "@/src/storage/encryption";

describe("encryption service (Web Crypto AES-256-GCM)", () => {
  it("round-trips a string", async () => {
    const key = await generateDeviceKey();
    const payload = await encryptString(key, "hello confidential world");
    expect(payload.alg).toBe("AES-256-GCM");
    expect(payload.version).toBe(ENCRYPTION_VERSION);
    expect(await decryptString(key, payload)).toBe("hello confidential world");
  });

  it("uses a unique IV per encryption", async () => {
    const key = await generateDeviceKey();
    const a = await encryptString(key, "same");
    const b = await encryptString(key, "same");
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext); // GCM nonce randomness
    expect(await decryptString(key, a)).toBe("same");
    expect(await decryptString(key, b)).toBe("same");
  });

  it("does not leak plaintext in the ciphertext", async () => {
    const key = await generateDeviceKey();
    const secret = "SENTINEL_PII_alice@example.invalid";
    const payload = await encryptString(key, secret);
    expect(JSON.stringify(payload)).not.toContain("SENTINEL_PII");
    expect(JSON.stringify(payload)).not.toContain("alice@example.invalid");
  });

  it("fails closed on tampered ciphertext (GCM auth tag)", async () => {
    const key = await generateDeviceKey();
    const payload = await encryptString(key, "integrity");
    const bytes = base64ToBytes(payload.ciphertext);
    bytes[0] ^= 0xff;
    await expect(decryptString(key, { ...payload, ciphertext: bytesToBase64(bytes) })).rejects.toThrow();
  });

  it("fails closed with the wrong key", async () => {
    const a = await generateDeviceKey();
    const b = await generateDeviceKey();
    const payload = await encryptString(a, "secret");
    await expect(decryptString(b, payload)).rejects.toThrow(/decryption_failed/);
  });

  it("generates a non-extractable device key", async () => {
    const key = await generateDeviceKey();
    expect(key.extractable).toBe(false);
    expect(key.algorithm).toMatchObject({ name: "AES-GCM", length: 256 });
    await expect(globalThis.crypto.subtle.exportKey("raw", key)).rejects.toThrow();
  });

  it("derives deterministic keys from password + salt (PBKDF2)", async () => {
    const salt = new Uint8Array(16).fill(7);
    const k1 = await deriveKeyFromPassword("correct horse", salt, 1000);
    const k2 = await deriveKeyFromPassword("correct horse", salt, 1000);
    const enc = await encryptString(k1, "x");
    expect(await decryptString(k2, enc)).toBe("x"); // same salt+password => same key
  });

  it("different salt => different key", async () => {
    const k1 = await deriveKeyFromPassword("pw", new Uint8Array(16).fill(1), 1000);
    const k2 = await deriveKeyFromPassword("pw", new Uint8Array(16).fill(2), 1000);
    const enc = await encryptString(k1, "x");
    await expect(decryptString(k2, enc)).rejects.toThrow();
  });
});

describe("versioned encrypted backup archives", () => {
  it("round-trips arbitrary JSON", async () => {
    const data = { hello: "world", n: 42, list: [1, 2, 3], nested: { a: true } };
    const archive = await encryptBackup("s3cret", data, { includesOriginals: false, counts: { documents: 1 } });
    expect(archive.formatVersion).toBe(BACKUP_FORMAT_VERSION);
    expect(archive.kdf).toBe("PBKDF2");
    expect(archive.kdfHash).toBe("SHA-256");
    expect(archive.salt).toBeTruthy();
    expect(isBackupArchive(archive)).toBe(true);
    expect(JSON.stringify(archive)).not.toContain("world");
    expect(await decryptBackup("s3cret", archive)).toEqual(data);
  });

  it("uses a random salt per backup", async () => {
    const a = await encryptBackup("pw", { x: 1 }, { includesOriginals: false, counts: {} });
    const b = await encryptBackup("pw", { x: 1 }, { includesOriginals: false, counts: {} });
    expect(a.salt).not.toBe(b.salt);
    expect(a.encryption.iv).not.toBe(b.encryption.iv);
  });

  it("rejects a wrong password", async () => {
    const archive = await encryptBackup("right", { secret: 1 }, { includesOriginals: false, counts: {} });
    await expect(decryptBackup("wrong", archive)).rejects.toThrow();
  });

  it("rejects a tampered archive (integrity)", async () => {
    const archive = await encryptBackup("pw", { secret: 1 }, { includesOriginals: false, counts: {} });
    const ct = base64ToBytes(archive.encryption.ciphertext);
    ct[ct.length - 1] ^= 0x01;
    const tampered = { ...archive, encryption: { ...archive.encryption, ciphertext: bytesToBase64(ct) } };
    await expect(decryptBackup("pw", tampered)).rejects.toThrow();
  });

  it("rejects unsupported formatVersion", async () => {
    const archive = await encryptBackup("pw", { x: 1 }, { includesOriginals: false, counts: {} });
    await expect(decryptBackup("pw", { ...archive, formatVersion: 999 })).rejects.toThrow(/formatVersion/);
  });

  it("isBackupArchive rejects junk", () => {
    expect(isBackupArchive(null)).toBe(false);
    expect(isBackupArchive({})).toBe(false);
    expect(isBackupArchive({ formatVersion: BACKUP_FORMAT_VERSION })).toBe(false);
  });
});
