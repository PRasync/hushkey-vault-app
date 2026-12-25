/**
 * The vault key encrypts all data of an account. It is never stored as it is.
 * Each way to unlock (passphrase, recovery code, PIN, biometrics) has its own
 * locked copy of the key. Changing one of them does not touch the data.
 *
 * On the server: the copies for the passphrase and the recovery code.
 * On the device: the copies for the PIN and biometrics (see deviceKeys.ts).
 */

import EncryptionService from "./encryption";
import { deriveKey, KDF_PARAMS } from "./argon2";
import type { KdfParams } from "./argon2";

/** A copy of the vault key, locked with a slow key from a typed secret */
export interface SecretLock extends KdfParams {
  v: 1;
  kdf: "argon2id";
  salt: string;
  /** IV + AES-GCM output */
  key: string;
}

/** A copy of the vault key, locked with a random 32-byte or 125-bit secret */
export interface RandomLock {
  v: 1;
  kdf: "hkdf-sha256";
  salt: string;
  key: string;
}

/** The passphrase, code or PIN does not open the lock */
export class WrongSecretError extends Error {
  constructor(message = "Wrong secret") {
    super(message);
    this.name = "WrongSecretError";
  }
}

const { toBase64, fromBase64 } = EncryptionService;
const bytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

export const newVaultKey = () => bytes(32);

export const sameKey = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);

/** `purpose` ties a lock to one user and one use. A copied lock does not open. */
async function seal(vaultKey: Uint8Array, key: CryptoKey, purpose: string) {
  const iv = bytes(12);
  const additionalData = new TextEncoder().encode(purpose);
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, key, vaultKey)
  );
  const result = new Uint8Array(iv.length + sealed.length);
  result.set(iv);
  result.set(sealed, iv.length);
  return toBase64(result);
}

async function open(sealed: string, key: CryptoKey, purpose: string) {
  const data = fromBase64(sealed);
  const additionalData = new TextEncoder().encode(purpose);
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: data.slice(0, 12), additionalData },
        key,
        data.slice(12)
      )
    );
  } catch {
    throw new WrongSecretError();
  }
}

const aesKey = (raw: Uint8Array) =>
  crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);

export async function lockWithSecret(
  vaultKey: Uint8Array,
  secret: string,
  purpose: string,
  params: KdfParams = KDF_PARAMS
): Promise<SecretLock> {
  const salt = bytes(16);
  const key = await aesKey(await deriveKey(secret, salt, params));
  return {
    v: 1,
    kdf: "argon2id",
    ...params,
    salt: toBase64(salt),
    key: await seal(vaultKey, key, purpose),
  };
}

export async function openWithSecret(
  lock: SecretLock,
  secret: string,
  purpose: string
): Promise<Uint8Array> {
  const { m, t, p } = lock;
  const key = await aesKey(
    await deriveKey(secret, fromBase64(lock.salt), { m, t, p })
  );
  return open(lock.key, key, purpose);
}

async function hkdfKey(secret: Uint8Array, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt, info: new Uint8Array() },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function lockWithRandom(
  vaultKey: Uint8Array,
  secret: Uint8Array,
  purpose: string
): Promise<RandomLock> {
  const salt = bytes(32);
  return {
    v: 1,
    kdf: "hkdf-sha256",
    salt: toBase64(salt),
    key: await seal(vaultKey, await hkdfKey(secret, salt), purpose),
  };
}

export async function openWithRandom(
  lock: RandomLock,
  secret: Uint8Array,
  purpose: string
): Promise<Uint8Array> {
  return open(lock.key, await hkdfKey(secret, fromBase64(lock.salt)), purpose);
}

// --- Passphrase ---

const passphrasePurpose = (userId: string) => `hushkey/passphrase/${userId}`;

/**
 * Capital letters do not matter, and neither do extra spaces: phone keyboards
 * add both. Never change this. It would lock out everyone with a passphrase.
 */
export const cleanPassphrase = (text: string) =>
  text.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

export const MIN_PASSPHRASE_LENGTH = 12;

/** Returns what is wrong with a new passphrase, or null */
export function checkPassphrase(text: string): string | null {
  const passphrase = cleanPassphrase(text);
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    return `Use at least ${MIN_PASSPHRASE_LENGTH} characters`;
  }
  if (/^[\d\s]+$/.test(passphrase)) return "Use words or letters, not only numbers";
  if (new Set(passphrase).size < 6) return "This is too easy to guess";
  if (/password|qwerty|abcdef|12345/i.test(passphrase) && passphrase.length < 20) {
    return "This is too easy to guess";
  }
  return null;
}

export const lockWithPassphrase = (key: Uint8Array, passphrase: string, userId: string) =>
  lockWithSecret(key, cleanPassphrase(passphrase), passphrasePurpose(userId));

export const openWithPassphrase = (lock: SecretLock, passphrase: string, userId: string) =>
  openWithSecret(lock, cleanPassphrase(passphrase), passphrasePurpose(userId));

export function randomBelow(limit: number): number {
  const max = Math.floor(2 ** 32 / limit) * limit;
  for (;;) {
    const [value] = crypto.getRandomValues(new Uint32Array(1));
    if (value < max) return value % limit;
  }
}

/** Five random words, more than 60 bits */
export async function suggestPassphrase(): Promise<string> {
  const { WORDS } = await import("./wordlist");
  return Array.from({ length: 5 }, () => WORDS[randomBelow(WORDS.length)]).join(" ");
}

// --- Recovery code ---

/** No I, L, O or U: they look like other characters */
const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_LENGTH = 25; // 125 bits

const recoveryPurpose = (userId: string) => `hushkey/recovery/${userId}`;

export function newRecoveryCode(): string {
  const code = Array.from(bytes(CODE_LENGTH), (byte) => CODE_ALPHABET[byte % 32]).join("");
  return code.match(/.{5}/g)!.join("-");
}

/** Accepts small letters, spaces, missing dashes and look-alike characters */
export const cleanRecoveryCode = (text: string) =>
  text
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");

export const lockWithRecoveryCode = (key: Uint8Array, code: string, userId: string) =>
  lockWithRandom(
    key,
    new TextEncoder().encode(cleanRecoveryCode(code)),
    recoveryPurpose(userId)
  );

export const openWithRecoveryCode = (lock: RandomLock, code: string, userId: string) =>
  openWithRandom(
    lock,
    new TextEncoder().encode(cleanRecoveryCode(code)),
    recoveryPurpose(userId)
  );
