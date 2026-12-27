import { beforeEach, expect, it, vi } from "vitest";
import { db, login, resetApp, unlock } from "./helpers";
import { network } from "./setup";
import { server } from "./fakeSupabase";
import DatabaseService from "../src/services/database";
import { syncWithServer, useConnectionStore } from "../src/stores/connection";
import { useItemStore } from "../src/stores/itemStore";
import { useVaultStore } from "../src/stores/vaultStore";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.spyOn(console, "error").mockImplementation(() => {});

const go = (online: boolean) => {
  network.online = online;
  window.dispatchEvent(new Event(online ? "online" : "offline"));
};

beforeEach(async () => {
  await resetApp();
  useVaultStore.setState({ vaults: [], favoriteItems: [] });
  useConnectionStore.setState({ isOnline: true });
});

it("knows when the internet goes and returns", () => {
  go(false);
  expect(useConnectionStore.getState().isOnline).toBe(false);
  go(true);
  expect(useConnectionStore.getState().isOnline).toBe(true);
});

it("sends offline changes and loads everything once when the internet returns", async () => {
  const key = unlock();
  const vault = await DatabaseService.createVault("user-1", "Family", "User", key);
  await DatabaseService.createItem(vault.id, { ...login("Bank"), isFavorite: true }, key);
  go(false);
  await useItemStore.getState().createItem(vault.id, login("Offline"));

  const loads = [
    vi.spyOn(DatabaseService, "getAllItems"),
    vi.spyOn(DatabaseService, "getVaults"),
    vi.spyOn(DatabaseService, "getCategories"),
    vi.spyOn(DatabaseService, "getFavoriteItems"),
  ];
  go(true);
  await syncWithServer(); // joins the run that the event started

  for (const load of loads) expect(load).toHaveBeenCalledTimes(1);
  expect(await db.syncQueue.count()).toBe(0);
  expect(server.rows("items")).toHaveLength(2);
  expect(useItemStore.getState().items.map(({ name }) => name)).toEqual(["Bank", "Offline"]);
  expect(useVaultStore.getState().vaults.map(({ name, itemCount }) => [name, itemCount])).toEqual([["Family", 2]]);
  expect(useVaultStore.getState().favoriteItems.map(({ name }) => name)).toEqual(["Bank"]);
});

it("does nothing without internet", async () => {
  unlock();
  network.online = false;
  const load = vi.spyOn(DatabaseService, "getAllItems").mockClear();
  await syncWithServer();
  expect(load).not.toHaveBeenCalled();
});
