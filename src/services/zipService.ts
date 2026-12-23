import JSZip from "jszip";
import EncryptionService from "./encryption";

export interface ZipEntry {
  name: string;
  content: string | Uint8Array;
}

export type ZipContents = Record<string, Uint8Array>;

class ZIPService {
  async createZip(files: ZipEntry[]): Promise<Blob> {
    const zip = new JSZip();

    for (const file of files) {
      zip.file(file.name, file.content);
    }

    const zipBlob = await zip.generateAsync({
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: { level: 9 },
    });

    return zipBlob;
  }

  /**
   * Encrypt each file, then put it in the ZIP as {name}.enc:
   * base64 of salt (16) + IV (12) + encrypted content.
   */
  async createPasswordProtectedZip(
    files: ZipEntry[],
    password: string
  ): Promise<Blob> {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await this.deriveKey(password, salt);

    const encrypted: ZipEntry[] = [];
    for (const { name, content } of files) {
      const data =
        typeof content === "string" ? new TextEncoder().encode(content) : content;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = new Uint8Array(
        await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data)
      );
      const result = new Uint8Array(28 + body.length);
      result.set(salt, 0);
      result.set(iv, 16);
      result.set(body, 28);
      encrypted.push({
        name: `${name}.enc`,
        content: EncryptionService.toBase64(result),
      });
    }
    return this.createZip(encrypted);
  }

  /** Read every file in a ZIP that is not encrypted. */
  async readZip(zipBlob: Blob): Promise<ZipContents> {
    const zip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
    const contents: ZipContents = {};
    for (const file of Object.values(zip.files)) {
      if (!file.dir) contents[file.name] = await file.async("uint8array");
    }
    return contents;
  }

  /** Read every file in a ZIP made by createPasswordProtectedZip. */
  async decryptZip(zipBlob: Blob, password: string): Promise<ZipContents> {
    const contents: ZipContents = {};
    // Older versions used a new salt for each file
    const keys = new Map<string, CryptoKey>();

    for (const [name, content] of Object.entries(await this.readZip(zipBlob))) {
      if (!name.endsWith(".enc")) continue;
      const data = EncryptionService.fromBase64(new TextDecoder().decode(content));
      const salt = data.slice(0, 16);
      const saltId = salt.join();
      const key = keys.get(saltId) ?? (await this.deriveKey(password, salt));
      keys.set(saltId, key);
      contents[name.slice(0, -".enc".length)] = new Uint8Array(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: data.slice(16, 28) },
          key,
          data.slice(28)
        )
      );
    }
    return contents;
  }

  private async deriveKey(
    password: string,
    salt: Uint8Array
  ): Promise<CryptoKey> {
    const encoder = new TextEncoder();
    const passwordData = encoder.encode(password);

    const baseKey = await crypto.subtle.importKey(
      "raw",
      passwordData,
      "PBKDF2",
      false,
      ["deriveBits", "deriveKey"]
    );

    return crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt,
        iterations: 600000,
        hash: "SHA-256",
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }
}

export default new ZIPService();
