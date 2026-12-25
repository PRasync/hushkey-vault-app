import EncryptionService from './encryption'

class ShareEncryptionService {
  async generateShareToken(): Promise<string> {
    const bytes = crypto.getRandomValues(new Uint8Array(24))
    return Array.from(bytes, b => b.toString(36)).join('').substring(0, 32)
  }

  async generateShareKey(): Promise<Uint8Array> {
    return crypto.getRandomValues(new Uint8Array(32))
  }

  async encryptForShare(data: any, shareKey: Uint8Array): Promise<string> {
    return await EncryptionService.encryptObject(data, shareKey)
  }

  async decryptShare<T>(encryptedData: string, shareKey: Uint8Array): Promise<T> {
    return await EncryptionService.decryptObject<T>(encryptedData, shareKey)
  }

  /**
   * What a visitor sends to show that they know the password. It is slow to
   * make, so guessing is slow. The password itself never leaves the device.
   */
  async passwordProof(password: string, salt: string): Promise<string> {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    )
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: EncryptionService.fromBase64(salt), iterations: 600000, hash: 'SHA-256' },
      keyMaterial,
      256
    )
    return EncryptionService.toBase64(new Uint8Array(bits))
  }

  /** Stored with the share. The proof cannot be read from it. */
  async hashPassword(password: string): Promise<string> {
    const salt = EncryptionService.generateSalt()
    return `v2:${salt}:${await this.sha256(await this.passwordProof(password, salt))}`
  }

  /**
   * Shows if a link is complete before a view is used up. The key is random
   * and 256 bits long, so this tells nothing about it.
   */
  async keyCheck(key: string): Promise<string> {
    return (await this.sha256(key)).slice(0, 16)
  }

  private async sha256(text: string): Promise<string> {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
  }

  shareKeyToString(key: Uint8Array): string {
    return EncryptionService.toBase64(key)
  }

  stringToShareKey(keyString: string): Uint8Array {
    return EncryptionService.fromBase64(keyString)
  }
}

export default new ShareEncryptionService()
