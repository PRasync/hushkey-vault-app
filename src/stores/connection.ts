/** Whether the internet is there, and the one place that syncs when it returns */

import { create } from "zustand";
import SyncService from "../services/syncService";
import { useItemStore } from "./itemStore";
import { useVaultStore } from "./vaultStore";

export const useConnectionStore = create<{ isOnline: boolean }>(() => ({
  isOnline: navigator.onLine,
}));

let running: Promise<void> | null = null;

async function run(): Promise<void> {
  // Send first, so that the reload brings back what was changed here
  await SyncService.processSyncQueue();
  await useVaultStore.getState().loadVaults();
  await useItemStore.getState().loadCategories();
  await useItemStore.getState().loadItems();
  await useVaultStore.getState().loadFavoriteItems();
}

/** Send what is waiting, then load everything again. Calls made meanwhile share one run. */
export async function syncWithServer(): Promise<void> {
  if (!navigator.onLine) return;
  running ??= run().finally(() => { running = null; });
  return running;
}

window.addEventListener("online", () => {
  useConnectionStore.setState({ isOnline: true });
  syncWithServer().catch((error) => console.error("Failed to sync with the server:", error));
});
window.addEventListener("offline", () => useConnectionStore.setState({ isOnline: false }));
