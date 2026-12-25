/**
 * IndexedDB Service using Dexie
 * For offline-first caching of encrypted data
 */

import Dexie, { Table } from 'dexie';
import EncryptionService from './encryption';

interface SyncRecord {
  id: string;
  lastSynced: string;
  pendingChanges: number;
}

interface VaultRecord {
  id: string;
  userId: string;
  nameEncrypted: string;
  descriptionEncrypted?: string;
  icon: string;
  isShared: boolean;
  sharedWith: string[];
  notesEncrypted?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

interface ItemRecord {
  id: string;
  vaultId: string;
  categoryId?: string;
  type: string;
  dataEncrypted: string;
  isFavorite: boolean;
  folder?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

interface CategoryRecord {
  id: string;
  userId: string;
  nameEncrypted: string;
  color: string;
  createdAt: string;
}

interface MetadataRecord {
  key: string;
  [key: string]: any;
}

interface SyncQueueRecord {
  id: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  entityType: 'vault' | 'item' | 'category';
  entityId: string;
  timestamp: string;
  /** Owner of the change. Missing on entries queued by older versions. */
  userId?: string;
  /** The change itself, encrypted with the master key */
  dataEncrypted?: string;
  /** Unencrypted change, only on entries queued by older versions */
  data?: any;
  /** Failed tries so far */
  attempts?: number;
}

class HushkeyDB extends Dexie {
  vaults!: Table<VaultRecord>;
  items!: Table<ItemRecord>;
  categories!: Table<CategoryRecord>;
  sync!: Table<SyncRecord>;
  metadata!: Table<MetadataRecord>;
  syncQueue!: Table<SyncQueueRecord>;

  constructor() {
    super('HushkeyDB');
    
    this.version(1).stores({
      vaults: 'id, userId, nameEncrypted, createdAt',
      items: 'id, vaultId, dataEncrypted, type, createdAt',
      categories: 'id, userId, nameEncrypted',
      sync: 'id, lastSynced, pendingChanges'
    });

    this.version(2).stores({
      vaults: 'id, userId, nameEncrypted, createdAt',
      items: 'id, vaultId, dataEncrypted, type, createdAt',
      categories: 'id, userId, nameEncrypted',
      sync: 'id, lastSynced, pendingChanges',
      metadata: 'key'
    });

    this.version(3).stores({
      vaults: 'id, userId, nameEncrypted, createdAt',
      items: 'id, vaultId, dataEncrypted, type, createdAt',
      categories: 'id, userId, nameEncrypted',
      sync: 'id, lastSynced, pendingChanges',
      metadata: 'key',
      syncQueue: 'id, timestamp, entityType'
    });
  }
}

const db = new HushkeyDB();

class IndexedDBService {
  private masterKey: Uint8Array | null = null;
  private userId: string | null = null;
  private lastQueuedAt = 0;

  /**
   * Set master key for encryption
   */
  setMasterKey(key: Uint8Array, userId: string): void {
    this.masterKey = key;
    this.userId = userId;
    this.encryptOldQueue(key.slice(), userId).catch((error) =>
      console.error('Failed to encrypt old sync queue:', error)
    );
  }

  /**
   * Clear master key
   */
  clearMasterKey(): void {
    this.masterKey = null;
  }

  /**
   * Encrypt data for IndexedDB
   */
  private async encryptForDB(data: any): Promise<string> {
    if (!this.masterKey) throw new Error('Master key not set');
    return await EncryptionService.encryptObject(data, this.masterKey);
  }

  /**
   * Decrypt data from IndexedDB
   */
  private async decryptFromDB<T>(encrypted: string): Promise<T> {
    if (!this.masterKey) throw new Error('Master key not set');
    return await EncryptionService.decryptObject<T>(encrypted, this.masterKey);
  }

  /**
   * Save a single vault to IndexedDB
   */
  async saveVault(vault: VaultRecord): Promise<void> {
    await db.vaults.put(vault);
  }

  /**
   * Bulk save vaults
   */
  async bulkSaveVaults(vaults: VaultRecord[]): Promise<void> {
    await db.vaults.bulkPut(vaults);
  }

  /**
   * Get all vaults for a user
   */
  async getVaults(userId: string): Promise<VaultRecord[]> {
    return await db.vaults.where('userId').equals(userId).toArray();
  }

  /**
   * Get a single vault by ID
   */
  async getVault(id: string): Promise<VaultRecord | undefined> {
    return await db.vaults.get(id);
  }

  /**
   * Delete a vault from IndexedDB
   */
  async deleteVault(id: string): Promise<void> {
    await db.vaults.delete(id);
  }

  /**
   * Save a single item (vault item) to IndexedDB
   */
  async saveVaultItem(item: ItemRecord): Promise<void> {
    await db.items.put(item);
  }

  /**
   * Bulk save items
   */
  async bulkSaveItems(items: ItemRecord[]): Promise<void> {
    await db.items.bulkPut(items);
  }

  /**
   * Replace all items, or the items of one vault. Items that were deleted on
   * another device must not stay behind.
   */
  async replaceItems(items: ItemRecord[], vaultId?: string): Promise<void> {
    await db.transaction('rw', db.items, async () => {
      if (vaultId) await db.items.where('vaultId').equals(vaultId).delete();
      else await db.items.clear();
      await db.items.bulkPut(items);
    });
  }

  async getAllItems(): Promise<ItemRecord[]> {
    return await db.items.toArray();
  }

  /**
   * Replace all vaults of a user
   */
  async replaceVaults(userId: string, vaults: VaultRecord[]): Promise<void> {
    await db.transaction('rw', db.vaults, async () => {
      await db.vaults.where('userId').equals(userId).delete();
      await db.vaults.bulkPut(vaults);
    });
  }

  /**
   * Get all items for a vault
   */
  async getVaultItems(vaultId: string): Promise<ItemRecord[]> {
    return await db.items.where('vaultId').equals(vaultId).toArray();
  }

  /**
   * Get a single item by ID
   */
  async getItem(id: string): Promise<ItemRecord | undefined> {
    return await db.items.get(id);
  }

  /**
   * Delete an item from IndexedDB
   */
  async deleteItem(id: string): Promise<void> {
    await db.items.delete(id);
  }

  /**
   * Save a category
   */
  async saveCategory(category: CategoryRecord): Promise<void> {
    await db.categories.put(category);
  }

  /**
   * Bulk save categories
   */
  async bulkSaveCategories(categories: CategoryRecord[]): Promise<void> {
    await db.categories.bulkPut(categories);
  }

  /**
   * Get all categories for a user
   */
  async getCategories(userId: string): Promise<CategoryRecord[]> {
    return await db.categories.where('userId').equals(userId).toArray();
  }

  /**
   * Delete a category
   */
  async deleteCategory(id: string): Promise<void> {
    await db.categories.delete(id);
  }

  /**
   * Update sync status
   */
  async updateSyncStatus(id: string, lastSynced: string, pendingChanges: number): Promise<void> {
    await db.sync.put({ id, lastSynced, pendingChanges });
  }

  /**
   * Get sync status
   */
  async getSyncStatus(id: string): Promise<SyncRecord | undefined> {
    return await db.sync.get(id);
  }

  /**
   * Clear all data from IndexedDB
   */
  async clearAll(): Promise<void> {
    await db.vaults.clear();
    await db.items.clear();
    await db.categories.clear();
    await db.sync.clear();
    await db.metadata.clear();
  }

  /** The user whose vault is open */
  currentUser(): string | null {
    return this.masterKey ? this.userId : null;
  }

  /** The names of the sites are private, so this is encrypted too */
  async saveIcons(userId: string, icons: unknown): Promise<void> {
    await db.metadata.put({ key: `icons_${userId}`, data: await this.encryptForDB(icons) });
  }

  async getIcons(userId: string): Promise<any> {
    const record = await db.metadata.get(`icons_${userId}`);
    return record ? await this.decryptFromDB(record.data) : null;
  }

  async saveSettings(userId: string, settings: any): Promise<void> {
    const encrypted = await this.encryptForDB(settings);
    await db.metadata.put({ key: `settings_${userId}`, data: encrypted, updated_at: new Date().toISOString() });
  }

  async getSettings(userId: string): Promise<any> {
    const record = await db.metadata.get(`settings_${userId}`);
    if (!record?.data) return null;
    return await this.decryptFromDB(record.data);
  }

  async saveDevice(userId: string, deviceId: string, deviceName?: string): Promise<void> {
    await db.metadata.put({ key: `device_${userId}`, deviceId, deviceName, last_seen: new Date().toISOString() });
  }

  async logActivity(userId: string, action: string, details: string): Promise<void> {
    const log = {
      key: `log_${crypto.randomUUID()}`,
      userId,
      action,
      details,
      created_at: new Date().toISOString(),
    };
    await db.metadata.put(log);
  }

  /**
   * Queue a change for sync when back online
   */
  async queueChange(action: 'CREATE' | 'UPDATE' | 'DELETE', entityType: 'vault' | 'item' | 'category', entityId: string, data: any): Promise<void> {
    const userId = this.userId;
    // The queue is sorted by time, so no two changes may share a timestamp
    this.lastQueuedAt = Math.max(Date.now(), this.lastQueuedAt + 1);
    const timestamp = new Date(this.lastQueuedAt).toISOString();
    const dataEncrypted = await this.encryptForDB(data);
    await db.syncQueue.add({
      id: crypto.randomUUID(),
      userId: userId ?? undefined,
      action,
      entityType,
      entityId,
      dataEncrypted,
      timestamp
    });
  }

  /**
   * Get pending sync queue of the current user, oldest first
   */
  async getSyncQueue(): Promise<SyncQueueRecord[]> {
    const queue = await db.syncQueue.orderBy('timestamp').toArray();
    return queue.filter((change) => !change.userId || change.userId === this.userId);
  }

  async getSyncQueueItem(id: string): Promise<SyncQueueRecord | undefined> {
    return await db.syncQueue.get(id);
  }

  /**
   * Decrypt the content of a queued change
   */
  async readChange(change: SyncQueueRecord, key: Uint8Array): Promise<any> {
    if (!change.dataEncrypted) return change.data ?? {};
    return await EncryptionService.decryptObject(change.dataEncrypted, key);
  }

  /**
   * Record a failed try. Returns the number of failed tries so far.
   */
  async markSyncFailed(change: SyncQueueRecord): Promise<number> {
    const attempts = (change.attempts ?? 0) + 1;
    await db.syncQueue.update(change.id, { attempts });
    return attempts;
  }

  /**
   * Older versions queued changes unencrypted. Encrypt what is left of them.
   */
  private async encryptOldQueue(key: Uint8Array, userId: string): Promise<void> {
    try {
      const old = await db.syncQueue.filter((change) => !change.dataEncrypted).toArray();
      for (const change of old) {
        const dataEncrypted = await EncryptionService.encryptObject(change.data ?? {}, key);
        // update() skips entries that were synced and removed meanwhile
        await db.syncQueue.update(change.id, { dataEncrypted, userId, data: undefined });
      }
    } finally {
      key.fill(0);
    }
  }

  /**
   * Clear sync queue item
   */
  async clearSyncQueueItem(id: string): Promise<void> {
    await db.syncQueue.delete(id);
  }

  /**
   * Get database instance (for advanced queries)
   */
  getDB(): HushkeyDB {
    return db;
  }
}

export default new IndexedDBService();
export type { VaultRecord, ItemRecord, CategoryRecord, SyncRecord, SyncQueueRecord };
