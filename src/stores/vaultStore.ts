/**
 * Vault Store using Zustand
 * The vaults, and the favourites shown above them. Items live in itemStore.
 */

import { create } from "zustand";
import DatabaseService from "../services/database";
import IndexedDBService from "../services/indexedDB";
import EncryptionService from "../services/encryption";
import SyncService from "../services/syncService";
import { readItemCache, readVaultCache } from "../services/itemCache";
import { itemFromChange, vaultFromChange } from "../utils/pendingChanges";
import { useAuthStore } from "./auth";
import { clearOnLock } from "./clearOnLock";
import { useItemStore } from "./itemStore";
import type { Vault, Item } from "../../types";
import { processInBatches } from "../utils/batchUtils";

interface VaultState {
  vaults: Vault[];
  favoriteItems: Item[];
  isLoading: boolean;
}

interface VaultActions {
  loadVaults: () => Promise<void>;
  createVault: (
    name: string,
    icon: string,
    description?: string,
    notes?: string
  ) => Promise<void>;
  updateVault: (vaultId: string, updates: Partial<Vault>) => Promise<void>;
  deleteVault: (vaultId: string) => Promise<void>;
  loadFavoriteItems: () => Promise<void>;
}

export const useVaultStore = create<VaultState & VaultActions>((set, get) => ({
  vaults: [],
  favoriteItems: [],
  isLoading: false,

  async loadVaults() {
    const { user, masterKey } = useAuthStore.getState();
    if (!user || !masterKey) return;

    set({ isLoading: true });

    try {
      const pending = await SyncService.getPending("vault");
      if (navigator.onLine) {
        // Online: Fetch from server and rebuild IndexedDB
        const serverVaults = await DatabaseService.getVaults(user.id, masterKey);
        // Optimize: Fetch all counts in one go
        const countsMap = await DatabaseService.getVaultItemCounts(user.id);

        const vaultsWithCounts = SyncService.applyPending(
          serverVaults.map((v) => ({
            ...v,
            itemCount: countsMap[v.id] || 0,
          })),
          pending,
          vaultFromChange
        );

        // Rebuild IndexedDB cache with encrypted data
        const vaultRecords = await processInBatches(vaultsWithCounts, async (v) => ({
            id: v.id,
            userId: user.id,
            nameEncrypted: await EncryptionService.encrypt(v.name, masterKey),
            descriptionEncrypted: v.description
              ? await EncryptionService.encrypt(v.description, masterKey)
              : undefined,
            icon: v.icon,
            isShared: v.isShared,
            sharedWith: v.sharedWith,
            notesEncrypted: v.notes
              ? await EncryptionService.encrypt(v.notes, masterKey)
              : undefined,
            createdAt: v.createdAt,
            updatedAt: v.createdAt,
            deletedAt: v.deletedAt,
          }));

        await IndexedDBService.replaceVaults(user.id, vaultRecords);
        set({
          vaults: vaultsWithCounts.filter((v) => !v.deletedAt),
          isLoading: false,
        });
        return;
      }
    } catch (error) {
      console.error("Failed to load vaults, using the offline copy:", error);
    }

    try {
      set({ vaults: await readVaultCache(user.id, masterKey), isLoading: false });
    } catch (error) {
      console.error("Failed to load vaults:", error);
      set({ isLoading: false });
    }
  },

  async createVault(
    name: string,
    icon: string,
    description?: string,
    notes?: string
  ) {
    const { user, masterKey } = useAuthStore.getState();
    if (!user || !masterKey) throw new Error("Not authenticated");

    const vaultId = crypto.randomUUID();
    const timestamp = new Date().toISOString();

    const vault = {
      id: vaultId,
      name,
      description,
      icon,
      createdAt: timestamp,
      itemCount: 0,
      isShared: false,
      sharedWith: [],
      notes,
    };

    // 1. Update local state immediately
    set({ vaults: [...get().vaults, vault] });

    // 2. Save to IndexedDB
    const nameEncrypted = await EncryptionService.encrypt(name, masterKey);
    const descriptionEncrypted = description
      ? await EncryptionService.encrypt(description, masterKey)
      : undefined;
    const notesEncrypted = notes
      ? await EncryptionService.encrypt(notes, masterKey)
      : undefined;

    await IndexedDBService.saveVault({
      id: vaultId,
      userId: user.id,
      nameEncrypted,
      descriptionEncrypted,
      icon,
      isShared: false,
      sharedWith: [],
      notesEncrypted,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    // 3. Queue and sync to server in background
    await SyncService.push("CREATE", "vault", vaultId, {
      name,
      icon,
      description,
      notes,
    });
  },

  async updateVault(vaultId: string, updates: Partial<Vault>) {
    const { user, masterKey } = useAuthStore.getState();
    if (!user || !masterKey) throw new Error("Not authenticated");

    // 1. Update local state immediately
    const vaults = get().vaults.map((v) =>
      v.id === vaultId ? { ...v, ...updates } : v
    );
    set({ vaults });

    // 2. Update IndexedDB
    const vault = vaults.find((v) => v.id === vaultId);
    if (vault) {
      const nameEncrypted = vault.name
        ? await EncryptionService.encrypt(vault.name, masterKey)
        : "";
      const descriptionEncrypted = vault.description
        ? await EncryptionService.encrypt(vault.description, masterKey)
        : undefined;
      const notesEncrypted = vault.notes
        ? await EncryptionService.encrypt(vault.notes, masterKey)
        : undefined;

      await IndexedDBService.saveVault({
        id: vaultId,
        userId: user.id,
        nameEncrypted,
        descriptionEncrypted,
        icon: vault.icon,
        isShared: vault.isShared,
        sharedWith: vault.sharedWith,
        notesEncrypted,
        createdAt: vault.createdAt,
        updatedAt: new Date().toISOString(),
      });
    }

    // 3. Queue and sync to server in background
    await SyncService.push("UPDATE", "vault", vaultId, updates);
  },

  async deleteVault(vaultId: string) {
    const { user, masterKey } = useAuthStore.getState();
    if (!masterKey) return;

    const timestamp = new Date().toISOString();

    const vault = get().vaults.find((v) => v.id === vaultId);

    // 1. Update IndexedDB with deletedAt
    if (vault) {
      await IndexedDBService.saveVault({
        id: vaultId,
        userId: user?.id || "",
        nameEncrypted: await EncryptionService.encrypt(vault.name, masterKey),
        descriptionEncrypted: vault.description
          ? await EncryptionService.encrypt(vault.description, masterKey)
          : undefined,
        icon: vault.icon,
        isShared: vault.isShared,
        sharedWith: vault.sharedWith,
        notesEncrypted: vault.notes
          ? await EncryptionService.encrypt(vault.notes, masterKey)
          : undefined,
        createdAt: vault.createdAt,
        updatedAt: timestamp,
        deletedAt: timestamp,
      });
    }

    // 2. Queue and sync to server in background
    await SyncService.push("DELETE", "vault", vaultId);

    // 3. Update local state - the vault takes its items along. Last, so that
    // the page of this vault stays as it is until it closes.
    set({
      vaults: get().vaults.filter((v) => v.id !== vaultId),
      favoriteItems: get().favoriteItems.filter((i) => i.vaultId !== vaultId),
    });
    useItemStore.setState(({ items }) => ({
      items: items.filter((i) => i.vaultId !== vaultId),
    }));
  },

  async loadFavoriteItems() {
    const { user, masterKey } = useAuthStore.getState();
    if (!user || !masterKey) return;

    try {
      let favorites: Item[];
      if (navigator.onLine) {
        // Read pending changes first, so nothing slips between
        const pending = await SyncService.getPending("item");
        const deletedVaults = new Set(
          (await SyncService.getPending("vault"))
            .filter(({ action }) => action === "DELETE")
            .map(({ entityId }) => entityId)
        );
        favorites = SyncService.applyPending(
          await DatabaseService.getFavoriteItems(user.id, masterKey, 10),
          pending,
          itemFromChange
        ).filter((item) => !deletedVaults.has(item.vaultId));
      } else {
        favorites = await readItemCache(user.id, masterKey);
      }
      set({ favoriteItems: favorites.filter((item) => item.isFavorite).slice(0, 10) });
    } catch (error) {
      console.error("Failed to load favorite items:", error);
    }
  },
}));

clearOnLock(useVaultStore, { vaults: [], favoriteItems: [] });
