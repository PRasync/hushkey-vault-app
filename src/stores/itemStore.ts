/**
 * Item Store - Complete CRUD operations for Items
 * Handles Supabase backend + IndexedDB offline sync
 */

import { create } from "zustand";
import { supabase } from "../supabaseClient";
import DatabaseService from "../services/database";
import IndexedDBService from "../services/indexedDB";
import EncryptionService from "../services/encryption";
import SyncService from "../services/syncService";
import { readCategoryCache, readItemCache, saveItemCache } from "../services/itemCache";
import { itemFromChange } from "../utils/pendingChanges";
import { useAuthStore } from "./auth";
import { clearOnLock } from "./clearOnLock";
import { SoundService } from "../services/soundService";
import { processInBatches } from "../utils/batchUtils";
import type { Item, Category } from "../../types";

interface ItemState {
  items: Item[];
  categories: Category[];
  isLoading: boolean;
  error: string | null;
  typeFilter: string;
}

interface ItemActions {
  // Items
  loadItems: (vaultId?: string) => Promise<void>;
  getItem: (itemId: string) => Promise<Item | null>;
  createItem: (vaultId: string, itemData: Partial<Item>) => Promise<Item>;
  updateItem: (itemId: string, updates: Partial<Item>) => Promise<void>;
  deleteItem: (itemId: string) => Promise<void>;
  toggleFavorite: (itemId: string) => Promise<void>;

  // Categories
  loadCategories: () => Promise<void>;

  // UI State
  setTypeFilter: (filter: string) => void;
}

export const useItemStore = create<ItemState & ItemActions>((set, get) => ({
  items: [],
  categories: [],
  isLoading: false,
  error: null,
  typeFilter: "ALL",

  async loadItems(vaultId?: string) {
    const { user, masterKey } = useAuthStore.getState();
    if (!user || !masterKey) {
      console.log("loadItems: No user or masterKey");
      return;
    }

    set({ isLoading: true, error: null });

    if (navigator.onLine) {
      try {
        // Read pending changes first, so nothing slips between
        const pending = await SyncService.getPending("item");
        const serverItems = vaultId
          ? await DatabaseService.getItems(vaultId, masterKey)
          : await DatabaseService.getAllItems(user.id, masterKey);

        const items = SyncService.applyPending(
          serverItems,
          pending,
          itemFromChange
        ).filter((i) => !i.deletedAt && (!vaultId || i.vaultId === vaultId));

        set({ items, isLoading: false });
        saveItemCache(items, masterKey, vaultId).catch((error) =>
          console.error("Failed to save the offline copy:", error)
        );
        return;
      } catch (error) {
        console.error("Failed to load items, using the offline copy:", error);
      }
    }

    try {
      const items = await readItemCache(user.id, masterKey, vaultId);
      set({ items, isLoading: false });
    } catch (error) {
      console.error("Failed to load items:", error);
      set({ isLoading: false, error: "Failed to load items" });
    }
  },

  async getItem(itemId: string) {
    const { user, masterKey } = useAuthStore.getState();
    if (!user || !masterKey) return null;

    const markOpened = () =>
      DatabaseService.updateLastAccessed(itemId).catch(() => {}); // not needed offline

    const localItem = get().items.find((i) => i.id === itemId);
    if (localItem) {
      if (navigator.onLine) void markOpened();
      return localItem;
    }

    if (navigator.onLine) {
      try {
        const { data, error } = await supabase
          .from("items")
          .select("*")
          .eq("id", itemId)
          .single();
        if (error) throw error;

        const decryptedData = await EncryptionService.decryptObject<
          Partial<Item>
        >(data.data_encrypted, masterKey);
        void markOpened();
        return {
          id: data.id,
          vaultId: data.vault_id,
          categoryId: data.category_id,
          type: data.type,
          isFavorite: data.is_favorite,
          folder: data.folder,
          lastUpdated: data.updated_at,
          deletedAt: data.deleted_at,
          ...(decryptedData || {}),
        } as Item;
      } catch (error) {
        console.error("Failed to get item, using the offline copy:", error);
      }
    }

    const cached = await readItemCache(user.id, masterKey).catch(() => []);
    return cached.find((i) => i.id === itemId) ?? null;
  },

  async createItem(vaultId: string, itemData: Partial<Item>) {
    const { user, masterKey } = useAuthStore.getState();
    if (!user || !masterKey) throw new Error("Not authenticated");

    const itemId = crypto.randomUUID();
    const timestamp = new Date().toISOString();

    const item: Item = {
      id: itemId,
      vaultId,
      categoryId: itemData.categoryId,
      type: itemData.type!,
      isFavorite: itemData.isFavorite || false,
      folder: itemData.folder,
      lastUpdated: timestamp,
      ...itemData,
    } as Item;

    // 1. Update local state immediately
    set({ items: [...get().items, item] });

    // 2. Save to IndexedDB
    const dataEncrypted = await EncryptionService.encryptObject(
      itemData,
      masterKey
    );
    await IndexedDBService.saveVaultItem({
      id: itemId,
      vaultId,
      categoryId: itemData.categoryId,
      type: itemData.type!,
      dataEncrypted,
      isFavorite: itemData.isFavorite || false,
      folder: itemData.folder,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    // 3. Queue and sync to server in background
    await SyncService.push("CREATE", "item", itemId, { ...itemData, vaultId });

    return item;
  },

  async updateItem(itemId: string, updates: Partial<Item>) {
    const { user, masterKey } = useAuthStore.getState();
    if (!user || !masterKey) throw new Error("Not authenticated");

    const timestamp = new Date().toISOString();

    // 1. Update local state immediately
    const items = get().items.map((i) =>
      i.id === itemId ? { ...i, ...updates, lastUpdated: timestamp } : i
    );
    set({ items });

    // 2. Update IndexedDB
    const item = items.find((i) => i.id === itemId);
    if (item) {
      const dataEncrypted = await EncryptionService.encryptObject(
        item,
        masterKey
      );
      await IndexedDBService.saveVaultItem({
        id: itemId,
        vaultId: item.vaultId,
        categoryId: item.categoryId,
        type: item.type,
        dataEncrypted,
        isFavorite: item.isFavorite,
        folder: item.folder,
        createdAt: item.lastUpdated,
        updatedAt: timestamp,
      });
    }

    // 3. Queue and sync to server in background
    await SyncService.push("UPDATE", "item", itemId, updates);
  },

  async deleteItem(itemId: string) {
    const { masterKey } = useAuthStore.getState();
    if (!masterKey) return;

    const timestamp = new Date().toISOString();
    SoundService.playTrash();

    const item = get().items.find((i) => i.id === itemId);

    // 1. Update local state - remove from display
    const items = get().items.filter((i) => i.id !== itemId);
    set({ items });

    // 2. Update IndexedDB with deletedAt
    if (item) {
      await IndexedDBService.saveVaultItem({
        id: itemId,
        vaultId: item.vaultId,
        categoryId: item.categoryId,
        type: item.type,
        dataEncrypted: await EncryptionService.encryptObject(item, masterKey),
        isFavorite: item.isFavorite,
        folder: item.folder,
        createdAt: item.lastUpdated,
        updatedAt: timestamp,
        deletedAt: timestamp,
      });
    }

    // 3. Queue and sync to server in background
    await SyncService.push("DELETE", "item", itemId);
  },

  async toggleFavorite(itemId: string) {
    const item = get().items.find((i) => i.id === itemId);
    if (!item) return;

    await get().updateItem(itemId, { isFavorite: !item.isFavorite });
  },

  async loadCategories() {
    const { user, masterKey } = useAuthStore.getState();
    if (!user || !masterKey) return;

    try {
      if (navigator.onLine) {
        const categories = await DatabaseService.getCategories(
          user.id,
          masterKey
        );
        set({ categories });
        await IndexedDBService.bulkSaveCategories(
          await processInBatches(categories, async (c) => ({
            id: c.id,
            userId: user.id,
            nameEncrypted: await EncryptionService.encrypt(c.name, masterKey),
            color: c.color,
            createdAt: new Date().toISOString(),
          }))
        );
      } else {
        // Offline: Load from IndexedDB
        set({ categories: await readCategoryCache(user.id, masterKey) });
      }
    } catch (error) {
      console.error("Failed to load categories:", error);
    }
  },

  setTypeFilter(filter: string) {
    set({ typeFilter: filter });
  },
}));

clearOnLock(useItemStore, { items: [], categories: [] });
