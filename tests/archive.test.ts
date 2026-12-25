import { beforeEach, expect, it, vi } from "vitest";
import { login, resetApp, unlock } from "./helpers";
import { network } from "./setup";
import { server } from "./fakeSupabase";
import DatabaseService from "../src/services/database";
import BackupService from "../src/services/backupService";
import HushKeyBackupService from "../src/services/hushkeyBackup";
import SyncService from "../src/services/syncService";
import { buildVaultShare, EMPTY_VAULT } from "../src/services/vaultShare";
import { useItemStore } from "../src/stores/itemStore";
import { isListed, moveToArchive, putBack } from "../src/utils/archive";
import { searchVault } from "../src/utils/searchUtils";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));

const store = () => useItemStore.getState();
const reload = async () => {
  await SyncService.processSyncQueue();
  useItemStore.setState({ items: [] });
  await store().loadItems();
};

async function start() {
  const key = unlock();
  const vault = await DatabaseService.createVault("user-1", "Family", "User", key);
  const bank = await DatabaseService.createItem(vault.id, { ...login("Bank"), isFavorite: true }, key);
  await store().loadItems();
  return { key, vault, bank };
}
beforeEach(resetApp);

it("leaves the lists and the search, and comes back unchanged", async () => {
  const { bank } = await start();
  await moveToArchive(bank);
  await reload();
  expect(store().items).toHaveLength(1); // Guardian reads this list
  expect(store().items.filter(isListed)).toEqual([]);
  expect(searchVault("bank", store().items, []).items).toEqual([]);

  await putBack(bank);
  await reload();
  const [item] = store().items.filter(isListed);
  expect(item).toMatchObject({ name: "Bank", isFavorite: true, data: { password: "s3cret-pw" } });
});

it("works offline, and the server never sees which items are archived", async () => {
  const { bank } = await start();
  network.online = false;
  await moveToArchive(bank);
  useItemStore.setState({ items: [] });
  await store().loadItems();
  expect(store().items[0].archivedAt).toBeTruthy();
  network.online = true;
  await reload();
  expect(store().items[0].archivedAt).toBeTruthy();
  expect(JSON.stringify(server.rows("items"))).not.toMatch(/archive/i);
});

it("stays out of a shared vault, and stays archived in a backup", async () => {
  const { key, vault, bank } = await start();
  await moveToArchive(bank);
  await reload();
  await expect(buildVaultShare(vault, key)).rejects.toThrow(EMPTY_VAULT);

  const { blob } = await BackupService.createBackup({ format: "hkb", pin: "horse battery staple lamp" });
  const data = await HushKeyBackupService.read(new File([blob], "a.hkb"), "horse battery staple lamp");
  expect(data.items[0].archivedAt).toBeTruthy();
});
