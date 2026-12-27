import JSZip from "jszip";
import EncryptionService from "./encryption";
import { Item, Vault, Category } from "../../types";
import type { UserSettingsRow } from "./database";

/**
 * The .hkb file.
 * 1.0 and 2.0: a JSON file (HKBFormat).
 * 3.0: a ZIP with that JSON as backup.json, and each attachment as files/{id}.
 */
export interface HKBFormat {
  version: string;
  timestamp: string;
  salt: string;
  pinHash: string;
  wrappedKey?: string; // New in V2
  data: {
    vaults: string;
    items: string;
    categories: string;
    settings: string;
    files?: string; // New in V3
  };
  integrity: string;
}

export interface BackupFile {
  id: string;
  itemId: string;
  name: string;
  mimeType: string;
}

export interface BackupData {
  vaults: Vault[];
  items: Item[];
  categories: Category[];
  settings: UserSettingsRow | null;
  files: BackupFile[];
  /** Content of each file by id. A file without content could not be read. */
  contents: Map<string, Uint8Array>;
}

class HushKeyBackupService {
  private readonly VERSION = "3.0";

  // 1. Generate random Transient Key (32 bytes)
  // 2. Encrypt Data and files with Transient Key
  // 3. Derive Key from PIN + Salt
  // 4. Encrypt Transient Key with PIN-Key -> Wrapped Key
  // 5. Store Wrapped Key, Salt, Data
  async create(data: BackupData, pin: string): Promise<Blob> {
    const salt = EncryptionService.generateSalt();
    const pinKey = await EncryptionService.deriveMasterKey(pin, salt);
    const transientKey = EncryptionService.generateKey();
    const encrypt = (part: unknown) =>
      EncryptionService.encryptObject(part, transientKey);

    const hkb: HKBFormat = {
      version: this.VERSION,
      timestamp: new Date().toISOString(),
      salt,
      pinHash: await this.hashKey(pinKey),
      wrappedKey: await EncryptionService.encrypt(
        JSON.stringify(Array.from(transientKey)),
        pinKey
      ),
      data: {
        vaults: await encrypt(data.vaults),
        items: await encrypt(data.items),
        categories: await encrypt(data.categories),
        settings: await encrypt(data.settings),
        files: await encrypt(data.files),
      },
      integrity: "",
    };
    hkb.integrity = await this.generateIntegrityHash(hkb);

    const zip = new JSZip();
    zip.file("backup.json", JSON.stringify(hkb));
    for (const [id, content] of data.contents) {
      zip.file(
        `files/${id}`,
        await EncryptionService.encryptBinary(content, transientKey)
      );
    }
    return zip.generateAsync({ type: "blob" });
  }

  /**
   * Open a backup of any version.
   * Version 1 needs the master key of the account that made it.
   */
  async read(
    file: Blob,
    pin: string,
    masterKey?: Uint8Array
  ): Promise<BackupData> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK"
    let hkb: HKBFormat;
    let zip: JSZip | null = null;
    try {
      zip = isZip ? await JSZip.loadAsync(bytes) : null;
      hkb = JSON.parse(
        zip
          ? await zip.file("backup.json")!.async("string")
          : new TextDecoder().decode(bytes)
      );
    } catch {
      throw new Error("This is not a HushKey backup, or the file is damaged");
    }

    if (!(await this.verifyIntegrity(hkb))) {
      throw new Error("Backup file integrity check failed");
    }

    const key = await this.getDataKey(hkb, pin, masterKey);
    const decrypt = <T>(part: string) =>
      EncryptionService.decryptObject<T>(part, key);

    const files = hkb.data.files
      ? await decrypt<BackupFile[]>(hkb.data.files)
      : [];
    const contents = new Map<string, Uint8Array>();
    for (const { id } of files) {
      const entry = zip?.file(`files/${id}`);
      if (!entry) continue;
      try {
        contents.set(
          id,
          await EncryptionService.decryptBinary(
            await entry.async("uint8array"),
            key
          )
        );
      } catch (error) {
        console.error(`Cannot read file ${id} in the backup:`, error);
      }
    }

    return {
      vaults: await decrypt<Vault[]>(hkb.data.vaults),
      items: await decrypt<Item[]>(hkb.data.items),
      categories: await decrypt<Category[]>(hkb.data.categories),
      settings: await decrypt<UserSettingsRow | null>(hkb.data.settings),
      files,
      contents,
    };
  }

  private async getDataKey(
    hkb: HKBFormat,
    pin: string,
    masterKey?: Uint8Array
  ): Promise<Uint8Array> {
    if (!hkb.wrappedKey) {
      // V1 is encrypted with the master key of the account
      if (!masterKey) {
        throw new Error("Unlock your vault to open this old backup");
      }
      return masterKey;
    }
    const pinKey = await EncryptionService.deriveMasterKey(pin, hkb.salt);
    if ((await this.hashKey(pinKey)) !== hkb.pinHash) {
      throw new Error("Wrong password or PIN");
    }
    return new Uint8Array(
      JSON.parse(await EncryptionService.decrypt(hkb.wrappedKey, pinKey))
    );
  }

  private async generateIntegrityHash(hkb: HKBFormat): Promise<string> {
    const dataString = JSON.stringify({
      version: hkb.version,
      timestamp: hkb.timestamp,
      salt: hkb.salt,
      pinHash: hkb.pinHash,
      wrappedKey: hkb.wrappedKey, // Added to integrity check
      data: hkb.data,
    });

    const encoder = new TextEncoder();
    const data = encoder.encode(dataString);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  private async verifyIntegrity(hkb: HKBFormat): Promise<boolean> {
    const expectedHash = await this.generateIntegrityHash(hkb);
    return expectedHash === hkb.integrity;
  }

  private async hashKey(key: Uint8Array): Promise<string> {
    const hashBuffer = await crypto.subtle.digest(
      "SHA-256",
      key.buffer as ArrayBuffer
    );
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }
}
export default new HushKeyBackupService();
