/**
 * The copies of the vault key on this device: one locked with the PIN, and
 * optionally one locked with biometrics. Signing out removes them.
 *
 * The PIN copy is locked twice: by the PIN, and by a device key that this
 * browser never gives out. A copied file alone cannot be opened with the PIN.
 */

import { lockWithSecret, lockWithRandom, openWithRandom, openWithSecret } from "./vaultKey";
import type { RandomLock, SecretLock } from "./vaultKey";

interface PinRecord {
  id: string;
  iv: Uint8Array;
  sealed: Uint8Array;
}

export interface BiometricRecord {
  id: string;
  credentialId: Uint8Array;
  /** Input for the passkey. It answers with the same secret each time. */
  prfSalt: Uint8Array;
  lock: RandomLock;
}

const DEVICE_KEY = "device-key";
/** Used up to version 1.1.10. It could open the vault without a PIN. */
const OLD_KEY = "hushkey-wrapping-key";

const pinId = (userId: string) => `pin:${userId}`;
const biometricId = (userId: string) => `biometric:${userId}`;

class DeviceKeyService {
  async hasPin(userId: string): Promise<boolean> {
    return !!(await this.get<PinRecord>(pinId(userId)));
  }

  async savePin(userId: string, pin: string, vaultKey: Uint8Array): Promise<void> {
    const lock = await lockWithSecret(vaultKey, pin, pinId(userId));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        await this.getDeviceKey(),
        new TextEncoder().encode(JSON.stringify(lock))
      )
    );
    await this.put({ id: pinId(userId), iv, sealed });
  }

  /** Throws WrongSecretError for a wrong PIN */
  async openWithPin(userId: string, pin: string): Promise<Uint8Array> {
    const record = await this.get<PinRecord>(pinId(userId));
    if (!record) throw new Error("No PIN is set on this device");
    const lock: SecretLock = JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: record.iv },
          await this.getDeviceKey(),
          record.sealed
        )
      )
    );
    return openWithSecret(lock, pin, pinId(userId));
  }

  getBiometric(userId: string): Promise<BiometricRecord | undefined> {
    return this.get<BiometricRecord>(biometricId(userId));
  }

  async saveBiometric(
    userId: string,
    credentialId: Uint8Array,
    prfSalt: Uint8Array,
    secret: Uint8Array,
    vaultKey: Uint8Array
  ): Promise<void> {
    const id = biometricId(userId);
    await this.put({
      id,
      credentialId,
      prfSalt,
      lock: await lockWithRandom(vaultKey, secret, id),
    });
  }

  openWithBiometric(record: BiometricRecord, secret: Uint8Array): Promise<Uint8Array> {
    return openWithRandom(record.lock, secret, record.id);
  }

  removeBiometric(userId: string): Promise<void> {
    return this.run("readwrite", (store) => store.delete(biometricId(userId)));
  }

  removeOldKey(): Promise<void> {
    return this.run("readwrite", (store) => store.delete(OLD_KEY));
  }

  /** Forget everything. The next unlock needs the passphrase. */
  clear(): Promise<void> {
    return this.run("readwrite", (store) => store.clear());
  }

  private async getDeviceKey(): Promise<CryptoKey> {
    const stored = await this.get<{ key: CryptoKey }>(DEVICE_KEY);
    if (stored) return stored.key;
    const key = await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false, // cannot be exported
      ["encrypt", "decrypt"]
    );
    await this.put({ id: DEVICE_KEY, key });
    return key;
  }

  private get<T>(id: string): Promise<T | undefined> {
    return this.run("readonly", (store) => store.get(id));
  }

  private async put<T extends { id: string }>(record: T): Promise<void> {
    await this.run("readwrite", (store) => store.put(record));
  }

  private async run<T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("hushkey-secure", 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("keys", { keyPath: "id" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = db.transaction("keys", mode);
        const request = action(transaction.objectStore("keys"));
        // Done only when it is really on disk
        transaction.oncomplete = () => resolve(request.result);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      db.close();
    }
  }
}

export default new DeviceKeyService();
