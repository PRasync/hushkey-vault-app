import { beforeEach, expect, it, vi } from "vitest";
import { db, login, resetApp, unlock } from "./helpers";
import { network } from "./setup";
import { server } from "./fakeSupabase";
import EncryptionService from "../src/services/encryption";
import IndexedDBService from "../src/services/indexedDB";
import SyncService from "../src/services/syncService";
import { useAuthStore } from "../src/stores/auth";
import { useItemStore } from "../src/stores/itemStore";
import { useVaultStore } from "../src/stores/vaultStore";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.spyOn(console, "error").mockImplementation(() => {});

const down = () => ({ code: "500", message: "server down" });
const items = () => useItemStore.getState();
const sync = () => SyncService.processSyncQueue();
const read = (row: any, key: Uint8Array) =>
  EncryptionService.decryptObject<any>(row.data_encrypted, key);

beforeEach(resetApp);

it("keeps a change that fails many times, then sends it", async () => {
  const key = unlock();
  server.onWrite = down;
  const item = await items().createItem("vault-1", login("Bank"));
  for (let i = 0; i < 6; i++) await sync();

  expect(await db.syncQueue.count()).toBe(1);
  expect(await SyncService.getSyncStatus()).toMatchObject({ pending: 1, failed: 1 });

  server.onWrite = null;
  await sync();
  expect(await db.syncQueue.count()).toBe(0);
  const [row] = server.rows("items");
  expect(row.id).toBe(item.id);
  expect((await read(row, key)).data.password).toBe("s3cret-pw");
});

it("retries on its own after a failure", async () => {
  unlock();
  server.onWrite = down;
  await items().createItem("vault-1", login("Bank"));
  await sync();
  server.onWrite = null;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    server.onWrite = down;
    await sync();
    server.onWrite = null;
    await vi.advanceTimersByTimeAsync(5 * 60_000);
  } finally {
    vi.useRealTimers();
  }
  await vi.waitFor(() => expect(server.rows("items")).toHaveLength(1));
});

it("stores no readable data in the queue", async () => {
  unlock();
  network.online = false;
  const item = await items().createItem("vault-1", login("Bank"));
  await items().updateItem(item.id, { name: "My Bank" } as any);
  await useVaultStore.getState().createVault("Family", "home", "our stuff");

  const stored = JSON.stringify(await db.syncQueue.toArray());
  expect(await db.syncQueue.count()).toBe(3);
  for (const secret of ["s3cret-pw", "Bank", "joe", "Family", "our stuff"]) {
    expect(stored).not.toContain(secret);
  }
});

it("encrypts entries queued by older versions and still sends them", async () => {
  await db.syncQueue.add({
    id: "old", action: "CREATE", entityType: "item", entityId: "item-1",
    data: { vaultId: "vault-1", ...login("Old") }, timestamp: "2026-01-01T00:00:00Z",
  });
  network.online = false;
  const key = unlock();
  await vi.waitFor(async () => {
    expect((await db.syncQueue.get("old"))?.dataEncrypted).toBeTruthy();
  });
  expect(JSON.stringify(await db.syncQueue.toArray())).not.toContain("s3cret-pw");

  network.online = true;
  await sync();
  expect((await read(server.rows("items")[0], key)).name).toBe("Old");
});

it("keeps the order of changes to one item and does not block others", async () => {
  const key = unlock();
  network.online = false;
  const a = await items().createItem("vault-1", login("A"));
  await items().updateItem(a.id, { name: "A2" } as any);
  await items().createItem("vault-1", login("B"));
  network.online = true;

  let first = true;
  server.onWrite = (table) => {
    if (table !== "items" || !first) return null;
    first = false;
    return down();
  };
  await sync();
  expect(server.rows("items")).toHaveLength(1);
  expect(await db.syncQueue.count()).toBe(2);

  await sync();
  const row = server.rows("items").find((r) => r.id === a.id)!;
  expect((await read(row, key)).name).toBe("A2");
  expect(await db.syncQueue.count()).toBe(0);
});

it("keeps the order of changes made in the same millisecond", async () => {
  const key = unlock();
  network.online = false;
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    const item = await items().createItem("vault-1", login("v0"));
    for (let i = 1; i <= 8; i++) {
      await items().updateItem(item.id, { name: `v${i}` } as any);
    }
  } finally {
    vi.useRealTimers();
  }
  network.online = true;
  await sync();
  expect(await db.syncQueue.count()).toBe(0);
  expect((await read(server.rows("items")[0], key)).name).toBe("v8");
});

it("does not replay an old edit over a newer one", async () => {
  const key = unlock();
  const item = await items().createItem("vault-1", login("v1"));
  await sync();
  server.onWrite = (_, op) => (op === "update" ? down() : null);
  await items().updateItem(item.id, { name: "v2" } as any);
  await sync();
  server.onWrite = null;
  await items().updateItem(item.id, { name: "v3" } as any);
  await sync();
  await sync();
  expect((await read(server.rows("items")[0], key)).name).toBe("v3");
});

it("treats an already created row as synced", async () => {
  unlock();
  network.online = false;
  const item = await items().createItem("vault-1", login("Bank"));
  server.rows("items").push({ id: item.id });
  network.online = true;
  await sync();
  expect(await db.syncQueue.count()).toBe(0);
  expect(server.rows("items")).toHaveLength(1);
});

it("keeps changes when the session has ended", async () => {
  unlock();
  server.sessionUserId = null;
  await items().createItem("vault-1", login("Bank"));
  await sync();
  expect(await db.syncQueue.count()).toBe(1);
  expect(server.writes).toEqual([]);
});

it("never sends one user's changes as another user", async () => {
  unlock("user-1");
  network.online = false;
  await items().createItem("vault-1", login("Bank"));
  network.online = true;
  unlock("user-2");
  await sync();
  expect(server.rows("items")).toEqual([]);
  expect(await db.syncQueue.count()).toBe(1);
});

it("uses the right key when the vault locks during a sync", async () => {
  const key = unlock();
  network.online = false;
  await items().createItem("vault-1", login("Bank"));
  await useVaultStore.getState().createVault("Family", "home", "our stuff");
  network.online = true;

  const wipe = () => {
    useAuthStore.getState().masterKey?.fill(0);
    IndexedDBService.clearMasterKey();
    useAuthStore.setState({ masterKey: null, isUnlocked: false });
  };
  server.beforeReply = wipe;
  await sync();
  expect((await read(server.rows("items")[0], key)).name).toBe("Bank");
  expect(await db.syncQueue.count()).toBe(1);
});

it("shows unsynced changes after a reload from the server", async () => {
  unlock();
  const kept = await items().createItem("vault-1", login("Kept"));
  const gone = await items().createItem("vault-1", login("Gone"));
  await sync();
  server.onWrite = down;
  await items().createItem("vault-1", login("New"));
  await items().updateItem(kept.id, { name: "Renamed" } as any);
  await items().deleteItem(gone.id);
  await sync();

  useItemStore.setState({ items: [] });
  await items().loadItems("vault-1");
  expect(items().items.map((i) => i.name).sort()).toEqual(["New", "Renamed"]);
});

it("moves the items to trash when a queued vault delete is sent", async () => {
  unlock();
  await useVaultStore.getState().createVault("Family", "home");
  await sync();
  const vaultId = server.rows("vaults")[0].id;
  await items().createItem(vaultId, login("Bank"));
  network.online = false;
  await sync();
  await useVaultStore.getState().deleteVault(vaultId);
  network.online = true;
  await sync();
  expect(server.rows("items")[0].is_deleted).toBe(true);
});
