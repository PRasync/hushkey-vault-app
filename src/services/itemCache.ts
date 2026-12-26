/** The copy of the items on this device, for use without internet */

import EncryptionService from "./encryption";
import IndexedDBService from "./indexedDB";
import SyncService from "./syncService";
import { itemFromChange, vaultFromChange } from "../utils/pendingChanges";
import { processInBatches } from "../utils/batchUtils";
import type { Category, Item, Vault } from "../../types";

/** Replace the copy of all items, or of one vault */
export async function saveItemCache(
  items: Item[],
  masterKey: Uint8Array,
  vaultId?: string
): Promise<void> {
  const records = await processInBatches(items, async (item) => ({
    id: item.id,
    vaultId: item.vaultId,
    categoryId: item.categoryId,
    type: item.type,
    dataEncrypted: await EncryptionService.encryptObject(item, masterKey),
    isFavorite: item.isFavorite,
    folder: item.folder,
    createdAt: item.lastUpdated,
    updatedAt: item.lastUpdated,
    deletedAt: item.deletedAt,
  }));
  await IndexedDBService.replaceItems(records, vaultId);
}

/** Read the copy, with the changes that are still waiting to be sent */
export async function readItemCache(
  userId: string,
  masterKey: Uint8Array,
  vaultId?: string
): Promise<Item[]> {
  const deletedVaults = new Set(
    (await IndexedDBService.getVaults(userId)).filter((v) => v.deletedAt).map((v) => v.id)
  );
  const records = (await IndexedDBService.getAllItems()).filter(
    (record) => record.dataEncrypted && !record.deletedAt && !deletedVaults.has(record.vaultId)
  );
  const cached = await processInBatches(records, async (record) => {
    try {
      const data = await EncryptionService.decryptObject<Partial<Item>>(
        record.dataEncrypted,
        masterKey
      );
      return {
        vaultId: record.vaultId,
        categoryId: record.categoryId,
        type: record.type,
        isFavorite: record.isFavorite,
        folder: record.folder,
        lastUpdated: record.updatedAt,
        ...data,
        id: record.id,
      } as Item;
    } catch {
      return null; // left behind by another account on this device
    }
  });

  return SyncService.applyPending(
    cached.filter((item): item is Item => !!item),
    await SyncService.getPending("item", masterKey),
    itemFromChange
  )
    .filter((item) => !vaultId || item.vaultId === vaultId)
    .sort((a, b) =>
      a.isFavorite !== b.isFavorite
        ? a.isFavorite ? -1 : 1
        : (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" })
    );
}

async function countCachedItems(): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  for (const { vaultId, deletedAt } of await IndexedDBService.getAllItems()) {
    if (!deletedAt) counts.set(vaultId, (counts.get(vaultId) ?? 0) + 1);
  }
  return counts;
}

/** Read the vaults on this device, with the changes that are waiting to be sent */
export async function readVaultCache(userId: string, masterKey: Uint8Array): Promise<Vault[]> {
  const counts = await countCachedItems();
  const records = (await IndexedDBService.getVaults(userId)).filter(
    (v) => v.nameEncrypted && !v.deletedAt
  );
  const open = (text?: string) =>
    text ? EncryptionService.decrypt(text, masterKey) : undefined;
  const vaults = await processInBatches(records, async (v) => ({
    id: v.id,
    name: (await open(v.nameEncrypted))!,
    description: await open(v.descriptionEncrypted),
    icon: v.icon,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
    itemCount: counts.get(v.id) ?? 0,
    isShared: v.isShared,
    sharedWith: v.sharedWith,
    notes: await open(v.notesEncrypted),
  }));
  return SyncService.applyPending<Vault>(
    vaults,
    await SyncService.getPending("vault", masterKey),
    vaultFromChange
  );
}

export async function readCategoryCache(userId: string, masterKey: Uint8Array): Promise<Category[]> {
  return processInBatches(await IndexedDBService.getCategories(userId), async (c) => ({
    id: c.id,
    name: await EncryptionService.decrypt(c.nameEncrypted, masterKey),
    color: c.color,
  }));
}
