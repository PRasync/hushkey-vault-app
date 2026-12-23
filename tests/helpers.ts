import EncryptionService from "../src/services/encryption";
import IndexedDBService from "../src/services/indexedDB";
import SyncService from "../src/services/syncService";
import { useAuthStore } from "../src/stores/auth";
import { useItemStore } from "../src/stores/itemStore";
import { network } from "./setup";
import { server } from "./fakeSupabase";

export const db = IndexedDBService.getDB();

export async function resetApp() {
  await SyncService.processSyncQueue();
  await Promise.all(db.tables.map((table) => table.clear()));
  server.reset();
  network.online = true;
  useItemStore.setState({ items: [], vaults: [] });
}

/** Unlock the app and return a copy of the vault key */
export function unlock(userId = "user-1", key = EncryptionService.generateKey()) {
  const kept = key.slice();
  server.sessionUserId = userId;
  useAuthStore.setState({
    user: { id: userId, email: "a@example.com" },
    masterKey: key,
    isUnlocked: true,
  });
  IndexedDBService.setMasterKey(key, userId);
  return kept;
}

export const login = (name: string, password = "s3cret-pw") =>
  ({ name, type: "LOGIN", data: { username: "joe", password } }) as any;
