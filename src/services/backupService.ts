import { Item, ItemType, Vault, Category } from "../../types";
import CSVExporter from "./csvExporter";
import ZIPService from "./zipService";
import type { ZipContents, ZipEntry } from "./zipService";
import HushKeyBackupService from "./hushkeyBackup";
import type { BackupData, BackupFile } from "./hushkeyBackup";
import AttachmentsService from "./attachmentsService";
import DatabaseService from "./database";
import EncryptionService from "./encryption";
import SyncService from "./syncService";
import { itemFromChange, vaultFromChange } from "../utils/pendingChanges";
import { processInBatches } from "../utils/batchUtils";
import { supabase } from "../supabaseClient";

export interface BackupOptions {
  format: "zip" | "hkb" | "raw_csv" | "raw_zip";
  password?: string;
  pin?: string;
}

export interface BackupProgress {
  stage: "preparing" | "encrypting" | "compressing" | "finalizing";
  progress: number;
  currentItem?: string;
  total?: number;
  current?: number;
}

export interface BackupResult {
  blob: Blob;
  /** Names of attachments that could not be read, so are not in the backup */
  missingFiles: string[];
}

export interface RestoreResult {
  vaults: number;
  categories: number;
  items: number;
  files: number;
  /** One line for each thing that was not restored */
  failed: string[];
}

export interface BackupHealth {
  status: "healthy" | "warning" | "critical";
  daysSinceLastBackup: number;
  totalBackups: number;
  lastBackupItemCount: number;
  recommendation: string;
}

/** How many items to send, or files to read, at the same time */
const PARALLEL = 5;

class BackupService {
  async createBackup(
    { format, password, pin }: BackupOptions,
    onProgress?: (progress: BackupProgress) => void
  ): Promise<BackupResult> {
    if (format === "zip" && !password) {
      throw new Error("Password required for ZIP backup");
    }
    if (format === "hkb" && !pin) throw new Error("PIN required for HKB backup");
    if (!navigator.onLine) {
      throw new Error("You are offline. Connect to the internet to make a backup.");
    }

    // The vault can lock during a long backup, which wipes the shared key
    const masterKey = (await this.getMasterKey()).slice();
    try {
      onProgress?.({ stage: "preparing", progress: 5 });
      const { data, missingFiles } = await this.collect(
        masterKey,
        format !== "raw_csv",
        onProgress
      );

      onProgress?.({ stage: "encrypting", progress: 80 });
      let blob: Blob;
      if (format === "hkb") {
        blob = await HushKeyBackupService.create(data, pin!);
      } else if (format === "zip") {
        blob = await ZIPService.createPasswordProtectedZip(
          await this.toZipEntries(data, false),
          password!
        );
      } else if (format === "raw_zip") {
        blob = await ZIPService.createZip(await this.toZipEntries(data, true));
      } else {
        blob = await ZIPService.createZip(await this.toCsvEntries(data));
      }

      onProgress?.({ stage: "finalizing", progress: 95 });
      await this.recordBackup(format, data.items.length, blob.size);
      onProgress?.({ stage: "finalizing", progress: 100 });
      return { blob, missingFiles };
    } finally {
      masterKey.fill(0);
    }
  }

  /** Read everything that belongs in a backup. The trash is left out. */
  private async collect(
    masterKey: Uint8Array,
    withFiles: boolean,
    onProgress?: (progress: BackupProgress) => void
  ): Promise<{ data: BackupData; missingFiles: string[] }> {
    const userId = await this.getUserId();

    // Include changes that the server does not have yet
    await SyncService.processSyncQueue();
    const pendingVaults = await SyncService.getPending("vault");
    const pendingItems = await SyncService.getPending("item");
    // Pending changes cannot be read once the vault is locked
    await this.getMasterKey();

    const vaults = SyncService.applyPending<Vault>(
      await DatabaseService.getVaults(userId, masterKey),
      pendingVaults,
      vaultFromChange
    );
    const items = SyncService.applyPending<Item>(
      await DatabaseService.getAllItems(userId, masterKey),
      pendingItems,
      itemFromChange
    ).filter((item) => !item.deletedAt);
    for (const vault of vaults) {
      vault.itemCount = items.filter((item) => item.vaultId === vault.id).length;
    }

    const data: BackupData = {
      vaults,
      items,
      categories: await DatabaseService.getCategories(userId, masterKey),
      settings: await DatabaseService.getUserSettings(userId),
      files: [],
      contents: new Map(),
    };
    const missingFiles: string[] = [];
    if (!withFiles) return { data, missingFiles };

    const itemNames = new Map(items.map((item) => [item.id, item.name]));
    const rows = (await AttachmentsService.getAllRows()).filter((row) =>
      itemNames.has(row.item_id)
    );
    let done = 0;
    await processInBatches(
      rows,
      async (row) => {
        let name = "a file";
        try {
          name = await EncryptionService.decrypt(row.name_encrypted, masterKey);
          const content = await AttachmentsService.readContent(
            row.file_data_encrypted,
            masterKey
          );
          data.contents.set(row.id, content);
          data.files.push({
            id: row.id,
            itemId: row.item_id,
            name,
            mimeType: row.mime_type,
          });
        } catch (error) {
          console.error(`Cannot back up attachment ${row.id}:`, error);
          missingFiles.push(`${name} (${itemNames.get(row.item_id)})`);
        }
        done++;
        onProgress?.({
          stage: "preparing",
          progress: 20 + (done / rows.length) * 60,
        });
      },
      PARALLEL
    );
    return { data, missingFiles };
  }

  /** CSV files for other apps. They do not hold every field. */
  private async toCsvEntries(data: BackupData): Promise<ZipEntry[]> {
    const entries: ZipEntry[] = [
      { name: "vaults.csv", content: await CSVExporter.exportVaults(data.vaults) },
      {
        name: "categories.csv",
        content: await CSVExporter.exportCategories(data.categories),
      },
    ];
    for (const type of Object.values(ItemType)) {
      if (!data.items.some((item) => item.type === type)) continue;
      entries.push({
        name: `items_${type.toLowerCase()}.csv`,
        content: await CSVExporter.exportByType(data.items, type),
      });
    }
    return entries;
  }

  /**
   * The CSV files, plus backup.json with every field, plus the attachments.
   * Names inside a ZIP are never encrypted, so an encrypted ZIP must leave the
   * names of the attachments out. backup.json holds them.
   */
  private async toZipEntries(
    data: BackupData,
    withFileNames: boolean
  ): Promise<ZipEntry[]> {
    const { contents, ...rest } = data;
    const entries = await this.toCsvEntries(data);
    entries.push({ name: "backup.json", content: JSON.stringify(rest) });
    for (const { id, name } of data.files) {
      const safeName = name.replace(/[/\\]/g, "_");
      entries.push({
        name: withFileNames ? `attachments/${id}/${safeName}` : `attachments/${id}`,
        content: contents.get(id)!,
      });
    }
    return entries;
  }

  private fromZipEntries(entries: ZipContents): BackupData {
    const text = (name: string) =>
      entries[name] && new TextDecoder().decode(entries[name]);
    const contents = new Map<string, Uint8Array>();

    const json = text("backup.json");
    if (json) {
      for (const [name, content] of Object.entries(entries)) {
        const [folder, id] = name.split("/");
        if (folder === "attachments") contents.set(id, content);
      }
      return { ...JSON.parse(json), contents };
    }

    // CSV export, or a ZIP from version 1.1.9 or older
    const data: BackupData = {
      vaults: CSVExporter.parse(text("vaults.csv") ?? "").map((row) => ({
        id: row["ID"],
        name: row["Name"],
        description: row["Description"] || undefined,
        icon: "Folder",
        createdAt: row["Created"],
        itemCount: 0,
        isShared: false,
        sharedWith: [],
      })),
      categories: CSVExporter.parse(text("categories.csv") ?? "").map((row) => ({
        id: row["ID"],
        name: row["Name"],
        color: row["Color"],
      })),
      items: [],
      settings: null,
      files: [],
      contents,
    };
    for (const type of Object.values(ItemType)) {
      const csv =
        text(`items_${type.toLowerCase()}.csv`) ?? text(`${type.toLowerCase()}.csv`);
      if (csv) data.items.push(...CSVExporter.parseItems(csv, type));
    }
    if (data.items.length === 0 && data.vaults.length === 0) {
      throw new Error("There is no HushKey data in this ZIP");
    }
    return data;
  }

  async isEncryptedZip(file: Blob): Promise<boolean> {
    return Object.keys(await ZIPService.readZip(file)).some((name) =>
      name.endsWith(".enc")
    );
  }

  async readRawZip(file: Blob): Promise<BackupData> {
    return this.fromZipEntries(await ZIPService.readZip(file));
  }

  async readEncryptedZip(file: Blob, password: string): Promise<BackupData> {
    let entries: ZipContents;
    try {
      entries = await ZIPService.decryptZip(file, password);
    } catch {
      throw new Error("Wrong password, or the file is damaged");
    }
    return this.fromZipEntries(entries);
  }

  /**
   * Add the chosen items of a backup to the account, with their vaults,
   * categories and files. When every item is chosen, empty vaults and unused
   * categories come back too. Nothing that is already in the account changes.
   */
  async restore(
    backup: BackupData,
    items: Item[],
    onProgress?: (percent: number) => void
  ): Promise<RestoreResult> {
    if (!navigator.onLine) {
      throw new Error("You are offline. Connect to the internet to import.");
    }
    const masterKey = (await this.getMasterKey()).slice();
    try {
      const userId = await this.getUserId();
      const result: RestoreResult = {
        vaults: 0, categories: 0, items: 0, files: 0, failed: [],
      };
      const everything = items.length === backup.items.length;

      const vaultIds = await this.restoreVaults(
        backup.vaults.filter(
          (vault) => everything || items.some((item) => item.vaultId === vault.id)
        ),
        userId, masterKey, result
      );
      const categoryIds = await this.restoreCategories(
        backup.categories.filter(
          (category) =>
            everything || items.some((item) => item.categoryId === category.id)
        ),
        userId, masterKey, result
      );

      // Items without a vault in the backup go to one new vault
      const known = new Set(backup.vaults.map((vault) => vault.id));
      if (items.some((item) => !known.has(item.vaultId))) {
        const vault = await DatabaseService.createVault(
          userId,
          `Imported ${new Date().toLocaleDateString()}`,
          "Folder",
          masterKey,
          "Imported items"
        );
        result.vaults++;
        for (const item of items) {
          if (!known.has(item.vaultId)) vaultIds.set(item.vaultId, vault.id);
        }
      }

      let done = 0;
      await processInBatches(
        items,
        async (item) => {
          const files = backup.files.filter((file) => file.itemId === item.id);
          const label = item.name || "Item without a name";
          try {
            const newId = await this.restoreItem(
              item, vaultIds, categoryIds, masterKey
            );
            result.items++;
            for (const file of files) {
              await this.restoreFile(
                file, backup.contents.get(file.id), newId, label,
                userId, masterKey, result
              );
            }
          } catch (error) {
            console.error("Failed to restore item:", error);
            const lost = files.length ? ` and its ${files.length} file(s)` : "";
            result.failed.push(`${label}${lost}`);
          }
          onProgress?.(Math.round((++done / items.length) * 100));
        },
        PARALLEL
      );
      return result;
    } finally {
      masterKey.fill(0);
    }
  }

  /** Create the vaults. Returns the new id of each old id. */
  private async restoreVaults(
    vaults: Vault[],
    userId: string,
    masterKey: Uint8Array,
    result: RestoreResult
  ): Promise<Map<string, string>> {
    const ids = new Map<string, string>();
    const existing = await DatabaseService.getVaults(userId, masterKey);
    for (const vault of vaults) {
      const taken = existing.some((other) => other.name === vault.name);
      const name = taken
        ? `${vault.name} (restored ${new Date().toLocaleDateString()})`
        : vault.name;
      try {
        const created = await DatabaseService.createVault(
          userId, name, vault.icon, masterKey, vault.description, vault.notes
        );
        ids.set(vault.id, created.id);
        result.vaults++;
      } catch (error) {
        console.error("Failed to restore vault:", error);
        result.failed.push(`Vault ${vault.name}`);
      }
    }
    return ids;
  }

  /** Create the categories, or use the ones with the same name. */
  private async restoreCategories(
    categories: Category[],
    userId: string,
    masterKey: Uint8Array,
    result: RestoreResult
  ): Promise<Map<string, string>> {
    const ids = new Map<string, string>();
    const existing = await DatabaseService.getCategories(userId, masterKey);
    for (const category of categories) {
      try {
        let match = existing.find(
          (other) => other.name.toLowerCase() === category.name.toLowerCase()
        );
        if (!match) {
          match = await DatabaseService.createCategory(
            userId, category.name, category.color, masterKey
          );
          existing.push(match);
          result.categories++;
        }
        ids.set(category.id, match.id);
      } catch (error) {
        console.error("Failed to restore category:", error);
        result.failed.push(`Category ${category.name}`);
      }
    }
    return ids;
  }

  private async restoreItem(
    item: Item,
    vaultIds: Map<string, string>,
    categoryIds: Map<string, string>,
    masterKey: Uint8Array
  ): Promise<string> {
    const { id: _oldId, deletedAt: _deletedAt, ...rest } = item;
    const vaultId = vaultIds.get(item.vaultId);
    if (!vaultId) throw new Error("Its vault was not restored");
    if (!item.type || !item.data) throw new Error("Item is damaged");

    const created = await DatabaseService.createItem(
      vaultId,
      { ...rest, vaultId, categoryId: categoryIds.get(item.categoryId ?? "") },
      masterKey
    );
    return created.id;
  }

  private async restoreFile(
    file: BackupFile,
    content: Uint8Array | undefined,
    itemId: string,
    itemName: string,
    userId: string,
    masterKey: Uint8Array,
    result: RestoreResult
  ): Promise<void> {
    try {
      if (!content) throw new Error("The file is damaged in the backup");
      await AttachmentsService.uploadFile(
        new File([content], file.name, { type: file.mimeType }),
        itemId, userId, masterKey
      );
      result.files++;
    } catch (error) {
      console.error("Failed to restore file:", error);
      result.failed.push(`File ${file.name} (${itemName})`);
    }
  }

  async recordBackup(
    type: string,
    itemCount: number,
    fileSize: number
  ): Promise<void> {
    const userId = await this.getUserId();

    await supabase.from("backup_history").insert({
      user_id: userId,
      backup_type: type,
      item_count: itemCount,
      file_size_bytes: fileSize,
      status: "completed",
    });

    await supabase
      .from("user_settings")
      .update({
        last_backup_at: new Date().toISOString(),
      })
      .eq("user_id", userId);
  }

  async getLastBackupDate(): Promise<Date | null> {
    const userId = await this.getUserId();

    const { data } = await supabase
      .from("user_settings")
      .select("last_backup_at")
      .eq("user_id", userId)
      .maybeSingle();

    return data?.last_backup_at ? new Date(data.last_backup_at) : null;
  }

  async getBackupHealth(): Promise<BackupHealth> {
    const userId = await this.getUserId();

    const { data: settings } = await supabase
      .from("user_settings")
      .select("last_backup_at, backup_frequency_days")
      .eq("user_id", userId)
      .maybeSingle();

    const { data: history, count } = await supabase
      .from("backup_history")
      .select("*", { count: "exact" })
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1);

    const lastBackup = settings?.last_backup_at
      ? new Date(settings.last_backup_at)
      : null;
    const daysSince = lastBackup
      ? Math.floor((Date.now() - lastBackup.getTime()) / (1000 * 60 * 60 * 24))
      : 999;
    const frequency = settings?.backup_frequency_days || 30;

    let status: "healthy" | "warning" | "critical" = "healthy";
    let recommendation = "Your backups are up to date";

    if (daysSince > frequency * 2) {
      status = "critical";
      recommendation = `Critical: Last backup was ${daysSince} days ago. Create a backup immediately!`;
    } else if (daysSince > frequency) {
      status = "warning";
      recommendation = `Warning: Last backup was ${daysSince} days ago. Consider creating a backup soon.`;
    } else if (!lastBackup) {
      status = "critical";
      recommendation = "No backups found. Create your first backup now!";
    }

    return {
      status,
      daysSinceLastBackup: daysSince,
      totalBackups: count || 0,
      lastBackupItemCount: history?.[0]?.item_count || 0,
      recommendation,
    };
  }

  private async getUserId(): Promise<string> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("User not authenticated");
    return user.id;
  }

  private async getMasterKey(): Promise<Uint8Array> {
    const authStore = await import("../stores/auth");
    const masterKey = authStore.useAuthStore.getState().masterKey;
    if (!masterKey)
      throw new Error(
        "Master key not available. Please unlock your vault first."
      );
    return masterKey;
  }
}

export default new BackupService();
