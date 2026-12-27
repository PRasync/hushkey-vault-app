import { beforeEach, expect, it, vi } from "vitest";
import { db, login, resetApp, unlock } from "./helpers";
import { network } from "./setup";
import { server } from "./fakeSupabase";
import DatabaseService from "../src/services/database";
import IndexedDBService from "../src/services/indexedDB";
import SyncService from "../src/services/syncService";
import EncryptionService from "../src/services/encryption";
import { useItemStore } from "../src/stores/itemStore";
import { useVaultStore } from "../src/stores/vaultStore";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.spyOn(console, "error").mockImplementation(() => {});

const down = () => ({ code: "500", message: "server down" });
const items = () => useItemStore.getState();
const vaults = () => useVaultStore.getState();
const names = () => items().items.map((i) => i.name);
const cached = (count: number) =>
  vi.waitFor(async () => expect(await db.items.count()).toBe(count));

/** Two vaults with one item each, seen online once. Then the internet is gone. */
async function goOffline() {
  const key = unlock();
  const a = await DatabaseService.createVault("user-1", "Family", "User", key);
  const b = await DatabaseService.createVault("user-1", "Work", "User", key);
  const bank = await DatabaseService.createItem(a.id, { ...login("Bank"), isFavorite: true }, key);
  const mail = await DatabaseService.createItem(b.id, login("Mail"), key);
  await vaults().loadVaults();
  await items().loadItems();
  await cached(2);
  disconnect();
  return { key, a, b, bank, mail };
}

function disconnect() {
  network.online = false;
  server.onRead = server.onWrite = down;
  useItemStore.setState({ items: [] });
  useVaultStore.setState({ vaults: [], favoriteItems: [] });
}

beforeEach(async () => {
  server.reset();
  await resetApp();
  useVaultStore.setState({ vaults: [], favoriteItems: [] });
});

it("shows all items, one vault, favourites and counts", async () => {
  const { a, bank } = await goOffline();
  await items().loadItems();
  expect(names()).toEqual(["Bank", "Mail"]);
  expect(items().items[0].data.password).toBe("s3cret-pw");
  await items().loadItems(a.id);
  expect(names()).toEqual(["Bank"]);
  await vaults().loadVaults();
  expect(vaults().vaults.map((v) => [v.name, v.itemCount]).sort()).toEqual([["Family", 1], ["Work", 1]]);
  await vaults().loadFavoriteItems();
  expect(vaults().favoriteItems.map((i) => i.id)).toEqual([bank.id]);
});

it("opens an item, from the list or from an address", async () => {
  const { mail } = await goOffline();
  expect((await items().getItem(mail.id))?.data.password).toBe("s3cret-pw");
  await items().loadItems();
  expect((await items().getItem(mail.id))?.name).toBe("Mail");
  expect(await items().getItem("nope")).toBeNull();
});

it("keeps changes made offline after the app is opened again", async () => {
  const { a, b, bank, mail } = await goOffline();
  await items().loadItems();
  await vaults().loadVaults();
  await items().createItem(a.id, login("New"));
  await items().updateItem(bank.id, { name: "My Bank" } as any);
  await items().deleteItem(mail.id);
  await vaults().updateVault(b.id, { name: "Office" });
  useItemStore.setState({ items: [] });
  useVaultStore.setState({ vaults: [] });

  await items().loadItems();
  expect(names()).toEqual(["My Bank", "New"]);
  await vaults().loadVaults();
  expect(vaults().vaults.map((v) => v.name).sort()).toEqual(["Family", "Office"]);
});

it("hides the items of a vault that was deleted offline", async () => {
  const { a } = await goOffline();
  await items().loadItems();
  await vaults().loadVaults();
  await vaults().loadFavoriteItems();
  await vaults().deleteVault(a.id);
  expect(names()).toEqual(["Mail"]);
  expect(vaults().favoriteItems).toEqual([]);

  useItemStore.setState({ items: [] });
  await items().loadItems();
  expect(names()).toEqual(["Mail"]);
  await vaults().loadVaults();
  expect(vaults().vaults.map((v) => v.name)).toEqual(["Work"]);
});

it("drops a favourite at once when its vault is deleted, before the server knows", async () => {
  const { a } = await goOffline();
  network.online = true;
  server.onRead = null; // it answers, but does not take changes yet
  await items().loadItems();
  await vaults().loadVaults();
  await vaults().loadFavoriteItems();
  expect(vaults().favoriteItems.map((i) => i.name)).toEqual(["Bank"]);

  await vaults().deleteVault(a.id);
  await vaults().loadFavoriteItems();
  expect(vaults().favoriteItems).toEqual([]);
});

it("drops a favourite at once when it is deleted, before the server knows", async () => {
  const { bank } = await goOffline();
  network.online = true;
  server.onRead = null;
  await items().loadItems();
  await items().deleteItem(bank.id);
  await vaults().loadFavoriteItems();
  expect(vaults().favoriteItems).toEqual([]);
});

it("uses the copy when there is internet but the server does not answer", async () => {
  await goOffline();
  network.online = true;
  await items().loadItems();
  await vaults().loadVaults();
  expect(names()).toEqual(["Bank", "Mail"]);
  expect(vaults().vaults).toHaveLength(2);
});

it("forgets what was deleted on another device", async () => {
  const { a, mail } = await goOffline();
  network.online = true;
  server.onRead = server.onWrite = null;
  await DatabaseService.deleteItem(mail.id);
  await DatabaseService.deleteVault(a.id);
  await vaults().loadVaults();
  await items().loadItems();
  await vi.waitFor(async () => expect(await db.items.get(mail.id)).toBeUndefined());
  expect(await db.vaults.get(a.id)).toBeUndefined();
});

it("skips items that another account left on the device", async () => {
  await goOffline();
  await IndexedDBService.saveVaultItem({
    id: "x", vaultId: "y", type: "LOGIN", isFavorite: false, createdAt: "", updatedAt: "",
    dataEncrypted: await EncryptionService.encryptObject({ name: "Theirs" }, EncryptionService.generateKey()),
  } as any);
  await items().loadItems();
  expect(names()).toEqual(["Bank", "Mail"]);
});

it("writes no names to the log on the server", async () => {
  unlock();
  await vaults().createVault("Family", "home");
  const vaultId = vaults().vaults[0].id;
  const item = await items().createItem(vaultId, login("My Bank"));
  await items().updateItem(item.id, { name: "Our Bank" } as any);
  await items().deleteItem(item.id);
  await SyncService.processSyncQueue();
  const log = server.rows("activity_logs").map((row) => row.details);
  expect(log).toEqual([
    `Created LOGIN item: ${item.id}`, `Updated item: ${item.id}`, `Moved item to trash: ${item.id}`,
  ]);
});
