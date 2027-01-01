/**
 * Database Service for Supabase operations
 * All data is encrypted client-side before storage
 */

import { supabase } from "../supabaseClient";
import EncryptionService from "./encryption";
import type { RandomLock, SecretLock } from "./vaultKey";
import type { AccentColor, Vault, Item, Category, AppNotification } from "../../types";

/** The locked copies of the vault key on the server */
export interface VaultKeyFields {
  passphrase_key: SecretLock;
  recovery_key: RandomLock;
}

export interface PinAttempt {
  allowed: boolean;
  /** After this one */
  attempts_left?: number;
  wait_seconds?: number;
}

export interface UserProfile {
  user_id: string;
  /** Older accounts only, together with pin_verification */
  salt?: string | null;
  pin_verification?: string | null;
  passphrase_key?: SecretLock | null;
  recovery_key?: RandomLock | null;
  name_encrypted?: string;
  public_key?: string;
  private_key_encrypted?: string;
  recovery_email_encrypted?: string;
  created_at: string;
  updated_at: string;
}

/** The settings of a user. A column can be empty in a row of an older version. */
export interface UserSettingsRow {
  auto_lock_minutes?: number | null;
  clipboard_clear_seconds?: number | null;
  allow_screenshots?: boolean | null;
  group_items_by_category?: boolean | null;
  theme?: string | null;
  accent_color?: AccentColor | null;
  auto_delete_days?: number | null;
  /** All other columns, such as notify_backup_health */
  [column: string]: unknown;
}

export interface DeviceRow {
  id: string;
  device_id: string;
  device_name: string | null;
  fingerprint: string | null;
  user_agent: string | null;
  last_active: string;
  created_at: string;
}

export interface ActivityLogRow {
  id: string;
  action: string;
  details: string;
  created_at: string;
}

const PAGE_SIZE = 1000;

/** Supabase returns at most 1000 rows at a time, without an error. Read them all. */
export async function readAllPages<T>(
  readPage: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await readPage(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data!);
    if (data!.length < PAGE_SIZE) return rows;
  }
}

class DatabaseService {
  /**
   * Update user profile name (encrypted)
   */
  async updateUserProfileName(
    userId: string,
    name: string,
    masterKey: Uint8Array
  ): Promise<void> {
    const nameEncrypted = await EncryptionService.encrypt(name, masterKey);
    const { error } = await supabase
      .from("user_profiles")
      .update({
        name_encrypted: nameEncrypted,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userId);

    if (error) throw error;
  }

  /**
   * Save the vault key of a new account. Returns false when the account
   * already has one: it is never replaced here.
   */
  async createUserProfile(
    userId: string,
    fields: VaultKeyFields & { name_encrypted: string }
  ): Promise<boolean> {
    const now = new Date().toISOString();
    const { error } = await supabase
      .from("user_profiles")
      .insert({ user_id: userId, ...fields, created_at: now, updated_at: now });
    if (!error) return true;
    if (error.code !== "23505") throw error;

    // The row exists. Older versions could leave one behind without a PIN,
    // when setup stopped halfway. Only such a row can be completed.
    const { data, error: updateError } = await supabase
      .from("user_profiles")
      .update({ ...fields, salt: null, updated_at: now })
      .eq("user_id", userId)
      .is("pin_verification", null)
      .is("passphrase_key", null)
      .select("user_id");
    if (updateError) throw updateError;
    return data.length === 1;
  }

  /** Replace locked copies of the vault key of an account */
  async updateVaultKeys(
    userId: string,
    fields: Partial<VaultKeyFields> & { name_encrypted?: string }
  ): Promise<void> {
    const { data, error } = await supabase
      .from("user_profiles")
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .select("user_id");
    if (error) throw error;
    // Without a session the server changes nothing and reports no error
    if (data.length !== 1) throw new Error("The key was not saved. Sign in again.");
  }

  /** Remove the PIN data of older versions. A PIN can be guessed from it. */
  async removeServerPin(userId: string): Promise<void> {
    const { error } = await supabase
      .from("user_profiles")
      .update({ salt: null, pin_verification: null })
      .eq("user_id", userId);
    if (error) throw error;
  }

  /**
   * Count a PIN try on the server. Returns null when the server cannot say:
   * then only the limit in this browser holds, so that the PIN works offline.
   */
  async startPinAttempt(): Promise<PinAttempt | null> {
    if (!navigator.onLine) return null;
    const { data, error } = await supabase.rpc("start_pin_attempt");
    if (error) throw error;
    return data;
  }

  /** The vault was opened: start the count again */
  async clearPinAttempts(): Promise<void> {
    if (!navigator.onLine) return;
    const { error } = await supabase.rpc("clear_pin_attempts");
    if (error) throw error;
  }

  /**
   * Get user profile
   */
  async getUserProfile(userId: string): Promise<UserProfile | null> {
    const { data, error } = await supabase
      .from("user_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(); // returns null (not 406) when no row exists

    if (error) throw error;
    return data;
  }

  /**
   * Get user profile name (decrypted)
   */
  async getUserProfileName(
    userId: string,
    masterKey: Uint8Array
  ): Promise<string | null> {
    const profile = await this.getUserProfile(userId);
    if (!profile?.name_encrypted) return null;
    return await EncryptionService.decrypt(profile.name_encrypted, masterKey);
  }

  /**
   * Create a vault (encrypt name and description)
   */
  async createVault(
    userId: string,
    name: string,
    icon: string,
    masterKey: Uint8Array,
    description?: string,
    notes?: string,
    id?: string
  ): Promise<Vault> {
    const nameEncrypted = await EncryptionService.encrypt(name, masterKey);
    const descriptionEncrypted = description
      ? await EncryptionService.encrypt(description, masterKey)
      : undefined;
    const notesEncrypted = notes
      ? await EncryptionService.encrypt(notes, masterKey)
      : undefined;

    const payload = {
      ...(id && { id }),
      user_id: userId,
      name_encrypted: nameEncrypted,
      description_encrypted: descriptionEncrypted,
      icon: icon,
      is_shared: false,
      shared_with: [],
      notes_encrypted: notesEncrypted,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("vaults")
      .insert(payload)
      .select()
      .single();

    if (error) throw error;

    // Decrypt for return
    return {
      id: data.id,
      name: await EncryptionService.decrypt(data.name_encrypted, masterKey),
      description: data.description_encrypted
        ? await EncryptionService.decrypt(data.description_encrypted, masterKey)
        : undefined,
      icon: data.icon,
      createdAt: data.created_at,
      itemCount: 0,
      isShared: data.is_shared,
      sharedWith: data.shared_with || [],
      notes: data.notes_encrypted
        ? await EncryptionService.decrypt(data.notes_encrypted, masterKey)
        : undefined,
      deletedAt: data.deleted_at,
    };
  }

  /**
   * Get all vaults for a user (decrypt names)
   */
  async getVaults(userId: string, masterKey: Uint8Array): Promise<Vault[]> {
    const { data, error } = await supabase
      .from("vaults")
      .select("*")
      .eq("user_id", userId)
      .is("deleted_at", null);

    if (error) throw error;

    // Decrypt vault names
    const vaults = await Promise.all(
      data.map(async (vault) => ({
        id: vault.id,
        name: await EncryptionService.decrypt(vault.name_encrypted, masterKey),
        description: vault.description_encrypted
          ? await EncryptionService.decrypt(
            vault.description_encrypted,
            masterKey
          )
          : undefined,
        icon: vault.icon,
        createdAt: vault.created_at,
        updatedAt: vault.updated_at,
        itemCount: 0, // Will be populated separately
        isShared: vault.is_shared,
        sharedWith: vault.shared_with || [],
        notes: vault.notes_encrypted
          ? await EncryptionService.decrypt(vault.notes_encrypted, masterKey)
          : undefined,
      }))
    );

    return vaults;
  }

  /**
   * Update a vault
   */
  async updateVault(
    vaultId: string,
    updates: Partial<Vault>,
    masterKey: Uint8Array
  ): Promise<void> {
    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (updates.name) {
      updateData.name_encrypted = await EncryptionService.encrypt(
        updates.name,
        masterKey
      );
    }
    if (updates.description !== undefined) {
      updateData.description_encrypted = updates.description
        ? await EncryptionService.encrypt(updates.description, masterKey)
        : null;
    }
    if (updates.icon) {
      updateData.icon = updates.icon;
    }
    if (updates.notes !== undefined) {
      updateData.notes_encrypted = updates.notes
        ? await EncryptionService.encrypt(updates.notes, masterKey)
        : null;
    }
    if (updates.isShared !== undefined) {
      updateData.is_shared = updates.isShared;
    }
    if (updates.sharedWith) {
      updateData.shared_with = updates.sharedWith;
    }

    const { error } = await supabase
      .from("vaults")
      .update(updateData)
      .eq("id", vaultId);

    if (error) throw error;
  }

  /**
   * Delete vault (soft delete)
   */
  async deleteVault(vaultId: string): Promise<void> {
    const { error } = await supabase
      .from("vaults")
      .update({
        is_deleted: true,
        deleted_at: new Date().toISOString(),
      })
      .eq("id", vaultId);

    if (error) throw error;
  }

  /**
   * Restore vault
   */
  async restoreVault(vaultId: string): Promise<void> {
    const { error } = await supabase
      .from("vaults")
      .update({
        is_deleted: false,
        deleted_at: null,
      })
      .eq("id", vaultId);

    if (error) throw error;
  }

  /**
   * Delete the stored files of an item, of a vault, or of the user. Always
   * before the entry itself: if this fails, the entry stays and the user can
   * try again.
   */
  private async deleteFiles(of?: "item_id" | "items.vault_id", id?: string): Promise<void> {
    const files = await readAllPages<{ file_data_encrypted: string }>((from, to) => {
      // The access rules give only the files of this user
      const query = supabase
        .from("file_attachments")
        .select("file_data_encrypted, items!inner(vault_id)");
      return (of ? query.eq(of, id!) : query).order("id").range(from, to);
    });
    const paths = files.map((file) => file.file_data_encrypted);
    for (let i = 0; i < paths.length; i += PAGE_SIZE) {
      const { error } = await supabase.storage
        .from("hushkey-vault")
        .remove(paths.slice(i, i + PAGE_SIZE));
      if (error) throw error;
    }
  }

  /**
   * Permanently delete vault
   */
  async permanentlyDeleteVault(vaultId: string): Promise<void> {
    await this.deleteFiles("items.vault_id", vaultId);
    const { error } = await supabase.from("vaults").delete().eq("id", vaultId);

    if (error) throw error;
  }

  /**
   * Create an item (encrypt all data as JSON blob)
   */
  async createItem(
    vaultId: string,
    itemData: Partial<Item>,
    masterKey: Uint8Array,
    id?: string
  ): Promise<Item> {
    // Encrypt the entire item data as JSON
    const dataEncrypted = await EncryptionService.encryptObject(
      itemData,
      masterKey
    );

    const payload = {
      ...(id && { id }),
      vault_id: vaultId,
      category_id: itemData.categoryId || null,
      type: itemData.type,
      data_encrypted: dataEncrypted,
      is_favorite: itemData.isFavorite || false,
      folder: itemData.folder || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("items")
      .insert(payload)
      .select()
      .single();

    if (error) throw error;

    // Decrypt for return
    const decryptedData = await EncryptionService.decryptObject<Partial<Item>>(
      data.data_encrypted,
      masterKey
    );

    return {
      id: data.id,
      vaultId: data.vault_id,
      categoryId: data.category_id,
      type: data.type,
      isFavorite: data.is_favorite,
      folder: data.folder,
      lastUpdated: data.updated_at,
      deletedAt: data.deleted_at,
      ...decryptedData,
    } as Item;
  }

  /**
   * Get all items for a vault (decrypt data)
   */
  async getItems(vaultId: string, masterKey: Uint8Array): Promise<Item[]> {
    const { data, error } = await supabase
      .from("items")
      .select("*")
      .eq("vault_id", vaultId)
      .eq("is_deleted", false)
      .is("deleted_at", null);

    if (error) throw error;

    // Decrypt item data
    const items = await Promise.all(
      data.map(async (item) => {
        const decryptedData = await EncryptionService.decryptObject<
          Partial<Item>
        >(item.data_encrypted, masterKey);

        return {
          id: item.id,
          vaultId: item.vault_id,
          categoryId: item.category_id,
          type: item.type,
          isFavorite: item.is_favorite,
          folder: item.folder,
          lastUpdated: item.updated_at,
          deletedAt: item.deleted_at,
          ...decryptedData,
        } as Item;
      })
    );

    // Sort: favorites first (alphabetically), then non-favorites (alphabetically)
    return items.sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return (a.name || "").localeCompare(b.name || "", undefined, {
        sensitivity: "base",
      });
    });
  }

  /**
   * Get all items across all vaults for a user
   */
  async getAllItems(userId: string, masterKey: Uint8Array): Promise<Item[]> {
    const data = await readAllPages((from, to) =>
      supabase
        .from("items")
        .select("*, vaults!inner(user_id)")
        .eq("vaults.user_id", userId)
        .eq("is_deleted", false)
        .is("deleted_at", null)
        .order("id")
        .range(from, to)
    );

    const items = await Promise.all(
      data.map(async (item) => {
        const decryptedData = await EncryptionService.decryptObject<
          Partial<Item>
        >(item.data_encrypted, masterKey);

        return {
          vaultId: item.vault_id,
          categoryId: item.category_id,
          type: item.type,
          isFavorite: item.is_favorite,
          folder: item.folder,
          lastUpdated: item.updated_at,
          deletedAt: item.deleted_at,
          ...decryptedData,
          id: item.id,
        } as Item;
      })
    );

    // Sort: favorites first (alphabetically), then non-favorites (alphabetically)
    return items.sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return (a.name || "").localeCompare(b.name || "", undefined, {
        sensitivity: "base",
      });
    });
  }

  /**
   * Get favorite items for quick access
   */
  async getFavoriteItems(
    userId: string,
    masterKey: Uint8Array,
    limit: number = 10
  ): Promise<Item[]> {
    const { data, error } = await supabase
      .from("items")
      .select(
        "id, vault_id, type, is_favorite, category_id, folder, deleted_at, updated_at, data_encrypted, vaults!inner(user_id)"
      )
      .eq("vaults.user_id", userId)
      .eq("is_favorite", true)
      .eq("is_deleted", false)
      .is("deleted_at", null)
      .order("last_accessed_at", { ascending: false, nullsFirst: false })
      .limit(limit);

    if (error) throw error;

    const items = await Promise.all(
      data.map(async (item) => {
        const decryptedData = await EncryptionService.decryptObject<
          Partial<Item>
        >(item.data_encrypted, masterKey);

        return {
          id: item.id,
          vaultId: item.vault_id,
          categoryId: item.category_id,
          type: item.type,
          isFavorite: item.is_favorite,
          folder: item.folder,
          lastUpdated: item.updated_at,
          deletedAt: item.deleted_at,
          ...decryptedData,
        } as Item;
      })
    );

    return items;
  }

  /**
   * Update last accessed timestamp for an item
   */
  async updateLastAccessed(itemId: string): Promise<void> {
    const { error } = await supabase
      .from("items")
      .update({ last_accessed_at: new Date().toISOString() })
      .eq("id", itemId);

    if (error) throw error;
  }

  /**
   * Get item counts for all vaults in a single query
   * Returns a map of vaultId -> count
   */
  async getVaultItemCounts(userId: string): Promise<Record<string, number>> {
    const { data, error } = await supabase
      .from("items")
      .select("vault_id, vaults!inner(user_id)")
      .eq("vaults.user_id", userId)
      .eq("is_deleted", false)
      .is("deleted_at", null);

    if (error) throw error;

    const counts: Record<string, number> = {};
    data.forEach((item) => {
      counts[item.vault_id] = (counts[item.vault_id] || 0) + 1;
    });

    return counts;
  }

  /**
   * Update an item
   */
  async updateItem(
    itemId: string,
    updates: Partial<Item>,
    masterKey: Uint8Array
  ): Promise<void> {
    // Fetch existing item to merge with updates
    const { data: existingItem, error: fetchError } = await supabase
      .from("items")
      .select("*")
      .eq("id", itemId)
      .single();

    if (fetchError) throw fetchError;

    // Decrypt existing data
    const existingData = await EncryptionService.decryptObject<Partial<Item>>(
      existingItem.data_encrypted,
      masterKey
    );

    // Merge existing data with updates
    const mergedData = { ...existingData, ...updates };

    // Encrypt the complete merged data
    const dataEncrypted = await EncryptionService.encryptObject(
      mergedData,
      masterKey
    );

    const updateData: Record<string, unknown> = {
      data_encrypted: dataEncrypted,
      updated_at: new Date().toISOString(),
    };

    if (updates.vaultId !== undefined) {
      updateData.vault_id = updates.vaultId;
    }
    if (updates.categoryId !== undefined) {
      updateData.category_id = updates.categoryId || null;
    }
    if (updates.isFavorite !== undefined) {
      updateData.is_favorite = updates.isFavorite;
    }
    if (updates.folder !== undefined) {
      updateData.folder = updates.folder || null;
    }

    const { error } = await supabase
      .from("items")
      .update(updateData)
      .eq("id", itemId);

    if (error) throw error;
  }

  /**
   * Delete item (soft delete)
   */
  async deleteItem(itemId: string): Promise<void> {
    const { error } = await supabase
      .from("items")
      .update({
        is_deleted: true,
        deleted_at: new Date().toISOString(),
      })
      .eq("id", itemId);

    if (error) throw error;
  }

  /**
   * Restore an item. When its vault is in the trash, that comes back too: a
   * vault takes everything in it along when it is deleted forever. Returns the
   * id of that vault, or null when only the item had to come back.
   */
  async restoreItem(itemId: string): Promise<string | null> {
    const { data: item, error: readError } = await supabase
      .from("items")
      .select("vault_id")
      .eq("id", itemId)
      .single();
    if (readError) throw readError;

    // The vault first: if the item then fails, it is still safe in the trash
    const { data: vaults, error: vaultError } = await supabase
      .from("vaults")
      .update({ is_deleted: false, deleted_at: null })
      .eq("id", item.vault_id)
      .eq("is_deleted", true)
      .select("id");
    if (vaultError) throw vaultError;

    const { error } = await supabase
      .from("items")
      .update({
        is_deleted: false,
        deleted_at: null,
      })
      .eq("id", itemId);

    if (error) throw error;
    return vaults.length > 0 ? item.vault_id : null;
  }

  /**
   * Permanently delete item
   */
  async permanentlyDeleteItem(itemId: string): Promise<void> {
    await this.deleteFiles("item_id", itemId);
    const { error } = await supabase.from("items").delete().eq("id", itemId);

    if (error) throw error;
  }

  /**
   * Create a category (encrypt name)
   */
  async createCategory(
    userId: string,
    name: string,
    color: string,
    masterKey: Uint8Array,
    id?: string
  ): Promise<Category> {
    const nameEncrypted = await EncryptionService.encrypt(name, masterKey);

    const payload = {
      ...(id && { id }),
      user_id: userId,
      name_encrypted: nameEncrypted,
      color: color,
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("categories")
      .insert(payload)
      .select()
      .single();

    if (error) throw error;

    return {
      id: data.id,
      name: await EncryptionService.decrypt(data.name_encrypted, masterKey),
      color: data.color,
    };
  }

  /**
   * Get all categories for a user (decrypt names)
   */
  async getCategories(
    userId: string,
    masterKey: Uint8Array
  ): Promise<Category[]> {
    const { data, error } = await supabase
      .from("categories")
      .select("*")
      .eq("user_id", userId);

    if (error) throw error;

    // Decrypt category names
    const categories = await Promise.all(
      data.map(async (category) => ({
        id: category.id,
        name: await EncryptionService.decrypt(
          category.name_encrypted,
          masterKey
        ),
        color: category.color,
      }))
    );

    return categories;
  }

  /**
   * Delete category
   */
  async deleteCategory(categoryId: string): Promise<void> {
    const { error } = await supabase
      .from("categories")
      .delete()
      .eq("id", categoryId);

    if (error) throw error;
  }

  /**
   * Save device info (upsert)
   * Enhanced with fingerprinting support
   */
  async saveDevice(
    userId: string,
    deviceId: string,
    deviceName: string = "Unknown Device",
    metadata: {
      fingerprint?: string;
      userAgent?: string;
      ipAddress?: string;
    } = {}
  ): Promise<void> {
    const { error } = await supabase.from("devices").upsert(
      {
        user_id: userId,
        device_id: deviceId,
        device_name: deviceName,
        fingerprint: metadata.fingerprint || "unknown",
        user_agent: metadata.userAgent || navigator.userAgent,
        ip_address: metadata.ipAddress,
        last_active: new Date().toISOString(), // Standardized to last_active
      },
      {
        onConflict: "device_id",
      }
    );

    if (error) throw error;
  }

  /**
   * Get active devices for user
   */
  async getDevices(userId: string): Promise<DeviceRow[]> {
    const { data, error } = await supabase
      .from("devices")
      .select("*")
      .eq("user_id", userId)
      .order("last_active", { ascending: false });

    if (error) throw error;
    return data || [];
  }

  /**
   * Log activity
   */
  async logActivity(
    userId: string,
    action: string,
    details: string
  ): Promise<void> {
    const { error } = await supabase.from("activity_logs").insert({
      user_id: userId,
      action: action,
      details: details,
      created_at: new Date().toISOString(),
    });

    if (error) throw error;
  }

  /**
   * Get activity logs
   */
  async getActivityLogs(userId: string, limit: number = 100): Promise<ActivityLogRow[]> {
    const { data, error } = await supabase
      .from("activity_logs")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  }

  /**
   * Get user settings
   */
  async getUserSettings(userId: string): Promise<UserSettingsRow | null> {
    const { data, error } = await supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  /**
   * Get auto-delete days setting
   */
  async getAutoDeleteDays(userId: string): Promise<number> {
    const settings = await this.getUserSettings(userId);
    return settings?.auto_delete_days ?? 30;
  }

  /**
   * Save user settings
   */
  async saveUserSettings(userId: string, settings: UserSettingsRow): Promise<void> {
    const { error } = await supabase.from("user_settings").upsert(
      {
        user_id: userId,
        ...settings,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "user_id",
      }
    );

    if (error) throw error;
  }

  /**
   * Delete the account, all data and all files. The server does it in one go,
   * so a problem on the way never leaves an account without its data.
   */
  async deleteUserAccount(userId: string): Promise<void> {
    const { error } = await supabase.functions.invoke('delete-user-account', {
      body: { userId },
    });
    if (error) throw error;
  }

  /**
   * Clear all user data except auth and profile
   */
  async clearAllUserData(userId: string): Promise<void> {
    await this.deleteFiles();
    // Items and attachments go with their vault
    for (const table of [
      "vaults",
      "categories",
      "user_settings",
      "devices",
      "activity_logs",
      "app_notifications",
    ]) {
      const { error } = await supabase.from(table).delete().eq("user_id", userId);
      if (error) throw error;
    }
  }

  /**
   * Create a notification
   */
  async createNotification(
    userId: string,
    notification: Partial<AppNotification>
  ): Promise<AppNotification> {
    const { data, error } = await supabase
      .from("app_notifications")
      .insert({
        user_id: userId,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        read: notification.read || false,
        created_at: new Date().toISOString(),
        metadata: {}, // Can start empty
      })
      .select()
      .single();

    if (error) throw error;

    return {
      id: data.id,
      title: data.title,
      message: data.message,
      type: data.type,
      timestamp: data.created_at,
      read: data.read,
    };
  }

  /**
   * Get notifications for a user
   */
  async getNotifications(
    userId: string,
    limit: number = 50
  ): Promise<AppNotification[]> {
    const { data, error } = await supabase
      .from("app_notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;

    return data.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      type: n.type,
      timestamp: n.created_at,
      read: n.read,
    }));
  }

  /**
   * Mark notification as read
   */
  async markNotificationRead(notificationId: string): Promise<void> {
    const { error } = await supabase
      .from("app_notifications")
      .update({ read: true })
      .eq("id", notificationId);

    if (error) throw error;
  }

  /**
   * Mark all notifications as read
   */
  async markAllNotificationsRead(userId: string): Promise<void> {
    const { error } = await supabase
      .from("app_notifications")
      .update({ read: true })
      .eq("user_id", userId)
      .eq("read", false);

    if (error) throw error;
  }

  /**
   * Delete notification
   */
  async deleteNotification(notificationId: string): Promise<void> {
    const { error } = await supabase
      .from("app_notifications")
      .delete()
      .eq("id", notificationId);

    if (error) throw error;
  }

  /**
   * Clear all notifications
   */
  async clearNotifications(userId: string): Promise<void> {
    const { error } = await supabase
      .from("app_notifications")
      .delete()
      .eq("user_id", userId);

    if (error) throw error;
  }
}

export default new DatabaseService();
