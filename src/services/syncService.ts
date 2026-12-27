/**
 * Sync Service
 *
 * Every local change goes through push(): it is saved (encrypted) in the
 * on-device queue first, then sent to the server. A change leaves the queue
 * only after the server accepted it.
 */

import IndexedDBService from "./indexedDB";
import type { ChangeData, SyncQueueRecord } from "./indexedDB";
import DatabaseService from "./database";
import { supabase } from "../supabaseClient";
import { useAuthStore } from "../stores/auth";
import type { Category, Item, Vault } from "../../types";

export interface PendingChange<T> {
  action: SyncQueueRecord["action"];
  entityId: string;
  timestamp: string;
  data: T;
}

const RETRY_BASE_MS = 5_000;
const RETRY_MAX_MS = 5 * 60_000;

class SyncService {
  private isSyncing = false;
  private runAgain = false;
  private currentRun: Promise<void> = Promise.resolve();
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Save a change on the device, then send it in the background.
   * Resolves once the change is safely queued.
   */
  async push<T extends keyof ChangeData>(
    action: SyncQueueRecord["action"],
    entityType: T,
    entityId: string,
    data: ChangeData[T] = {}
  ): Promise<void> {
    await IndexedDBService.queueChange(action, entityType, entityId, data);
    void this.processSyncQueue();
  }

  /**
   * Send queued changes in order. Resolves when the queue has been tried.
   * A call made while a run is active joins it and triggers one more pass.
   */
  processSyncQueue(): Promise<void> {
    if (this.isSyncing) {
      this.runAgain = true;
      return this.currentRun;
    }
    this.isSyncing = true;
    this.currentRun = this.run();
    return this.currentRun;
  }

  private async run(): Promise<void> {
    let failedAttempts: number[] = [];
    // lock() wipes the shared key in place, so work on a copy
    let key: Uint8Array | null = null;

    try {
      do {
        this.runAgain = false;
        failedAttempts = [];

        const { user, masterKey } = useAuthStore.getState();
        if (!navigator.onLine || !user || !masterKey) break;
        key?.fill(0);
        key = masterKey.slice();

        // Without a session the server ignores writes but reports no error
        const { data } = await supabase.auth.getSession();
        if (data.session?.user?.id !== user.id) break;

        failedAttempts = await this.sendAll(user.id, key);
      } while (this.runAgain);
    } catch (error) {
      console.error("Sync run failed:", error);
    } finally {
      key?.fill(0);
      this.isSyncing = false;
      this.scheduleRetry(failedAttempts);
    }
  }

  /** One pass over the queue. Returns the attempt count of each failure. */
  private async sendAll(userId: string, key: Uint8Array): Promise<number[]> {
    const failed: number[] = [];
    const blocked = new Set<string>();

    for (const { id } of await IndexedDBService.getSyncQueue()) {
      const { user, isUnlocked } = useAuthStore.getState();
      if (!isUnlocked || user?.id !== userId || !navigator.onLine) break;

      // Read again: another tab may have sent it already
      const change = await IndexedDBService.getSyncQueueItem(id);
      // Keep the order of changes to the same entry
      if (!change || blocked.has(change.entityId)) continue;

      try {
        const data = await IndexedDBService.readChange(change, key);
        await this.send(change, data, userId, key);
        await IndexedDBService.clearSyncQueueItem(id);
      } catch (error) {
        console.error(
          `Failed to sync ${change.entityType} ${change.entityId}:`,
          error
        );
        blocked.add(change.entityId);
        failed.push(await IndexedDBService.markSyncFailed(change));
      }
    }

    return failed;
  }

  private scheduleRetry(failedAttempts: number[]): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (failedAttempts.length === 0) return;

    const delay = Math.min(
      RETRY_BASE_MS * 2 ** (Math.min(...failedAttempts) - 1),
      RETRY_MAX_MS
    );
    this.retryTimer = setTimeout(() => void this.processSyncQueue(), delay);
  }

  private async send(
    change: SyncQueueRecord,
    data: ChangeData[keyof ChangeData],
    userId: string,
    key: Uint8Array
  ): Promise<void> {
    try {
      switch (change.entityType) {
        case "vault":
          return await this.sendVault(change, data as Partial<Vault>, userId, key);
        case "item":
          return await this.sendItem(change, data as Partial<Item>, userId, key);
        case "category":
          return await this.sendCategory(change, data as Partial<Category>, userId, key);
      }
    } catch (problem) {
      const error = problem as { code?: string; message?: string } | null;
      // The row was created earlier, but the reply never reached us
      const alreadyCreated =
        change.action === "CREATE" &&
        error?.code === "23505" &&
        String(error?.message).includes("_pkey");
      if (!alreadyCreated) throw problem;
    }
  }

  private async sendVault(
    { action, entityId }: SyncQueueRecord,
    data: Partial<Vault>,
    userId: string,
    key: Uint8Array
  ): Promise<void> {
    switch (action) {
      case "CREATE":
        await DatabaseService.createVault(
          userId,
          data.name!,
          data.icon!,
          key,
          data.description,
          data.notes,
          entityId
        );
        break;
      case "UPDATE":
        await DatabaseService.updateVault(entityId, data, key);
        break;
      case "DELETE": {
        await DatabaseService.deleteVault(entityId);
        const { error } = await supabase
          .from("items")
          .update({ is_deleted: true, deleted_at: new Date().toISOString() })
          .eq("vault_id", entityId);
        if (error) throw error;
        this.log(userId, "DELETE", "Moved vault to trash");
        break;
      }
    }
  }

  private async sendItem(
    { action, entityId }: SyncQueueRecord,
    data: Partial<Item>,
    userId: string,
    key: Uint8Array
  ): Promise<void> {
    switch (action) {
      case "CREATE":
        await DatabaseService.createItem(data.vaultId!, data, key, entityId);
        this.log(userId, "CREATE", `Created ${data.type} item: ${entityId}`);
        break;
      case "UPDATE":
        await DatabaseService.updateItem(entityId, data, key);
        this.log(userId, "UPDATE", `Updated item: ${entityId}`);
        break;
      case "DELETE":
        await DatabaseService.deleteItem(entityId);
        this.log(userId, "DELETE", `Moved item to trash: ${entityId}`);
        break;
    }
  }

  private async sendCategory(
    { action, entityId }: SyncQueueRecord,
    data: Partial<Category>,
    userId: string,
    key: Uint8Array
  ): Promise<void> {
    switch (action) {
      case "CREATE":
        await DatabaseService.createCategory(
          userId,
          data.name!,
          data.color!,
          key,
          entityId
        );
        break;
      case "DELETE":
        await DatabaseService.deleteCategory(entityId);
        break;
    }
  }

  /** The log is readable on the server: only ids here, never names */
  private log(userId: string, action: string, details: string): void {
    DatabaseService.logActivity(userId, action, details).catch((error) =>
      console.error("Failed to log activity:", error)
    );
  }

  /**
   * Changes the server does not have yet. Read these BEFORE fetching from
   * the server, then pass them to applyPending, so nothing slips between.
   */
  async getPending<T extends keyof ChangeData>(
    entityType: T,
    masterKey = useAuthStore.getState().masterKey
  ): Promise<PendingChange<ChangeData[T]>[]> {
    if (!masterKey) return [];

    const pending: PendingChange<ChangeData[T]>[] = [];
    for (const change of await IndexedDBService.getSyncQueue()) {
      if (change.entityType !== entityType) continue;
      try {
        const data = await IndexedDBService.readChange(change, masterKey);
        pending.push({
          action: change.action,
          entityId: change.entityId,
          timestamp: change.timestamp,
          data: data as ChangeData[T],
        });
      } catch (error) {
        console.error(`Cannot read queued change ${change.id}:`, error);
      }
    }
    return pending;
  }

  /** Lay pending changes over a list loaded from the server or the cache. */
  applyPending<T extends { id: string }>(
    list: T[],
    pending: PendingChange<Partial<T>>[],
    fromCreate: (change: PendingChange<Partial<T>>) => T
  ): T[] {
    const byId = new Map(list.map((entry) => [entry.id, entry]));
    for (const change of pending) {
      const current = byId.get(change.entityId);
      if (change.action === "DELETE") {
        byId.delete(change.entityId);
      } else if (change.action === "CREATE") {
        if (!current) byId.set(change.entityId, fromCreate(change));
      } else if (current) {
        byId.set(change.entityId, { ...current, ...change.data });
      }
    }
    return [...byId.values()];
  }

  async getSyncStatus(): Promise<{
    pending: number;
    failed: number;
    syncing: boolean;
  }> {
    const queue = await IndexedDBService.getSyncQueue();
    return {
      pending: queue.length,
      failed: queue.filter((change) => change.attempts).length,
      syncing: this.isSyncing,
    };
  }
}

export default new SyncService();
