/** Overwrite a key in memory, so it does not stay there after use. */
class SecureMemoryService {
  secureWipe(data: Uint8Array): void {
    data.fill(0);
  }
}

export default new SecureMemoryService();
