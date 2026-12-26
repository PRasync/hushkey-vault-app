import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, login, resetApp } from "./helpers";
import { network } from "./setup";
import { server } from "./fakeSupabase";
import DatabaseService from "../src/services/database";
import DeviceKeys from "../src/services/deviceKeys";
import { newRecoveryCode } from "../src/services/vaultKey";
import { useAuthStore } from "../src/stores/auth";
import { useCategoryStore } from "../src/stores/categoryStore";
import { ask, toast, useFeedback } from "../src/stores/feedback";
import { useGuardianStore } from "../src/stores/guardianStore";
import { useItemStore } from "../src/stores/itemStore";
import { useShareStore } from "../src/stores/shareStore";
import { useTrashStore } from "../src/stores/trashStore";
import { useVaultStore } from "../src/stores/vaultStore";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.mock("../src/services/argon2", async (original) => ({
  ...(await original<typeof import("../src/services/argon2")>()),
  KDF_PARAMS: { m: 64, t: 1, p: 1 },
}));
vi.spyOn(console, "error").mockImplementation(() => {});
vi.spyOn(console, "warn").mockImplementation(() => {});

const PIN = "246810";
const PASS = "my dog eats blue socks";
const auth = () => useAuthStore.getState();
const stores = {
  items: useItemStore, vaults: useVaultStore, trash: useTrashStore,
  categories: useCategoryStore, guardian: useGuardianStore, shares: useShareStore,
};
/** Everything the app holds in memory, as text */
const memory = () => JSON.stringify([...Object.values(stores).map((store) => store.getState()), useFeedback.getState()]);
const SECRETS = /s3cret-pw|Bank|Mail|Family|Private|token-1/;

async function loadEverything() {
  await Promise.all([
    useItemStore.getState().loadItems(), useItemStore.getState().loadVaults(), useItemStore.getState().loadCategories(),
    useVaultStore.getState().loadVaults(), useVaultStore.getState().loadItems(),
    useVaultStore.getState().loadCategories(), useVaultStore.getState().loadFavoriteItems(),
    useTrashStore.getState().loadTrash(), useCategoryStore.getState().loadCategories(),
    useShareStore.getState().fetchShares(auth().user!.id),
  ]);
  await vi.waitFor(async () => expect(await db.items.count()).toBe(1));
}

/** A user with one favourite, one item in the trash, a category and a share */
beforeEach(async () => {
  server.beforeReply = null;
  await resetApp();
  localStorage.clear();
  await DeviceKeys.clear();
  useAuthStore.setState({ user: null, masterKey: null, isUnlocked: false, account: "unknown", hasPin: false, protect: null, deviceSetup: null });
  await auth().signUp("a@example.com", "Passw0rd!x");
  await auth().createVault("Ann", PASS, newRecoveryCode());
  await auth().setDevicePin(PIN);
  auth().finishDeviceSetup();
  const { user, masterKey } = auth();
  const vault = await DatabaseService.createVault(user!.id, "Family", "User", masterKey!);
  await DatabaseService.createItem(vault.id, { ...login("Bank"), isFavorite: true }, masterKey!);
  const old = await DatabaseService.createItem(vault.id, login("Mail"), masterKey!);
  await DatabaseService.deleteItem(old.id);
  await DatabaseService.createCategory(user!.id, "Private", "bg-red-500", masterKey!);
  server.rows("shares").push({ id: "s1", user_id: user!.id, share_token: "token-1" });
  await loadEverything();
});

describe("lock", () => {
  it("leaves nothing readable in memory", async () => {
    await useGuardianStore.getState().startScan(auth().user!.id, useItemStore.getState().items);
    toast("Moved to Family");
    const answer = ask({ title: "Delete “Bank”?", message: "", confirmText: "Delete" });
    expect(memory()).toMatch(SECRETS);

    await auth().lock();
    expect(memory()).not.toMatch(SECRETS);
    expect(await answer).toBe(false); // an open question must not work after the lock
    expect(useGuardianStore.getState().lastScan).toBeNull();
  });

  it("also drops what a slow request brings after the lock", async () => {
    let release = () => {};
    let asked = 0;
    // The vaults are open already when the count of the items is still missing
    server.beforeReply = () => (++asked === 2 ? new Promise<void>((resolve) => { release = resolve; }) : undefined);
    const loading = useItemStore.getState().loadVaults();
    await vi.waitFor(() => expect(asked).toBe(2));
    server.beforeReply = null;
    await auth().lock();
    release();
    await loading;
    expect(memory()).not.toMatch(SECRETS);
  });

  it("shows everything again at the moment of the unlock, before the server answers", async () => {
    await auth().lock();
    server.beforeReply = null;
    let seen: string[] = [];
    const stop = useAuthStore.subscribe((state) => {
      if (state.isUnlocked) queueMicrotask(() => { seen = [memory()]; });
    });
    server.onRead = (table) => (/items|vaults|categories/.test(table) ? { message: "too slow" } : null);
    await auth().unlockWithPin(PIN);
    stop();
    expect(seen[0]).toMatch(/s3cret-pw/);
    expect(useItemStore.getState().items.map(({ name }) => name)).toEqual(["Bank"]);
    expect(useVaultStore.getState().vaults.map(({ name, itemCount }) => [name, itemCount])).toEqual([["Family", 1]]);
    expect(useVaultStore.getState().favoriteItems.map(({ name }) => name)).toEqual(["Bank"]);
    expect(useItemStore.getState().categories.map(({ name }) => name)).toEqual(["Private"]);
    server.onRead = null;
  });

  it("shows changes that were made offline and are not sent yet", async () => {
    network.online = false;
    const [vault] = useVaultStore.getState().vaults;
    const bank = useItemStore.getState().items[0];
    await useItemStore.getState().createItem(vault.id, login("Offline"));
    await useItemStore.getState().deleteItem(bank.id);
    await auth().lock();
    await auth().unlockWithPin(PIN);
    expect(useItemStore.getState().items.map(({ name }) => name)).toEqual(["Offline"]);
  });

  it("still knows whether the internet is there", async () => {
    useVaultStore.setState({ isOnline: false });
    await auth().lock();
    expect(useVaultStore.getState().isOnline).toBe(false);
  });
});

describe("sign out", () => {
  it("removes the keys and all data of this device, also from memory", async () => {
    const id = auth().user!.id;
    const key = auth().masterKey!;
    expect(await db.items.count()).toBe(1);
    expect(await db.vaults.count()).toBe(1);
    expect(await db.categories.count()).toBe(1);

    await auth().signOut();
    for (const table of [db.items, db.vaults, db.categories, db.metadata, db.sync]) {
      expect(await table.count(), table.name).toBe(0);
    }
    expect(await DeviceKeys.hasPin(id)).toBe(false);
    expect([...key].every((byte) => byte === 0)).toBe(true);
    expect([auth().user, auth().masterKey, auth().isUnlocked]).toEqual([null, null, false]);
    expect(memory()).not.toMatch(SECRETS);
    expect(JSON.stringify({ ...localStorage })).not.toMatch(SECRETS);
  });
});
