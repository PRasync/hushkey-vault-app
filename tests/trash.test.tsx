import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { login, resetApp, unlock } from "./helpers";
import { server } from "./fakeSupabase";
import DatabaseService from "../src/services/database";
import { useTrashStore } from "../src/stores/trashStore";
import { useFeedback } from "../src/stores/feedback";
import Trash from "../src/pages/Trash";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.spyOn(console, "error").mockImplementation(() => {});

const ANN = "user-1";
const DAY = 24 * 60 * 60 * 1000;
const trash = () => useTrashStore.getState();
const row = (table: string, id: string) => server.rows(table).find((entry) => entry.id === id);
const visible = async () =>
  (await DatabaseService.getAllItems(ANN, key)).map(({ name }) => name).sort();
const visibleVaults = async () =>
  (await DatabaseService.getVaults(ANN, key)).map(({ name }) => name).sort();
let key: Uint8Array;

beforeEach(async () => {
  await resetApp();
  useTrashStore.setState({ deletedItems: [], deletedVaults: [], error: null });
  useFeedback.setState({ toasts: [], question: null });
  key = unlock(ANN);
});
afterEach(cleanup);

/** A vault with items, moved to the trash some days ago */
async function trashedVault(name: string, itemNames: string[], daysAgo = 0) {
  const vault = await DatabaseService.createVault(ANN, name, "User", key);
  const items = [];
  for (const itemName of itemNames) items.push(await DatabaseService.createItem(vault.id, login(itemName), key));
  for (const { id } of items) await DatabaseService.deleteItem(id);
  await DatabaseService.deleteVault(vault.id);
  const at = new Date(Date.now() - daysAgo * DAY).toISOString();
  for (const entry of [row("vaults", vault.id)!, ...items.map(({ id }) => row("items", id)!)]) entry.deleted_at = at;
  return { vault, items };
}

it("brings the vault back with an item of a deleted vault, and leaves the other items in the trash", async () => {
  const { vault, items: [bank, mail] } = await trashedVault("Family", ["Bank", "Mail"], 29);
  const other = await trashedVault("Work", ["Server"], 29);
  await trash().loadTrash();

  expect(await trash().restoreItem(bank.id)).toBe("Family");
  expect(await visible()).toEqual(["Bank"]);
  expect(await visibleVaults()).toEqual(["Family"]);
  expect(trash().deletedVaults.map(({ id }) => id)).toEqual([other.vault.id]);
  expect(trash().deletedItems.map(({ name }) => name).sort()).toEqual(["Mail", "Server"]);

  // Later, the clean-up must not take the vault and the item away
  for (const { id } of [vault, other.vault]) if (row("vaults", id)!.is_deleted) row("vaults", id)!.deleted_at = new Date(Date.now() - 40 * DAY).toISOString();
  await trash().cleanupExpiredTrash(30);
  expect(await visible()).toEqual(["Bank"]);
  expect(await visibleVaults()).toEqual(["Family"]);
  expect(row("vaults", other.vault.id)).toBeUndefined();
  expect(row("items", mail.id)?.is_deleted).toBe(true);
});

it("changes only the item when its vault is not deleted", async () => {
  const vault = await DatabaseService.createVault(ANN, "Family", "User", key);
  const bank = await DatabaseService.createItem(vault.id, login("Bank"), key);
  await DatabaseService.deleteItem(bank.id);
  await trash().loadTrash();
  expect(await trash().restoreItem(bank.id)).toBeNull();
  expect(await visible()).toEqual(["Bank"]);
});

it("keeps the item in the trash when its vault cannot come back, so that it can be tried again", async () => {
  const { items: [bank] } = await trashedVault("Family", ["Bank"]);
  await trash().loadTrash();
  server.onWrite = (table) => (table === "vaults" ? { code: "500", message: "server down" } : null);
  await expect(trash().restoreItem(bank.id)).rejects.toBeTruthy();
  server.onWrite = null;
  expect(await visible()).toEqual([]);
  expect(trash().deletedItems).toHaveLength(1);
  expect(await trash().restoreItem(bank.id)).toBe("Family");
  expect(await visible()).toEqual(["Bank"]);
});

it("says on the page that the vault came back too", async () => {
  await trashedVault("Family", ["Bank"]);
  render(<MemoryRouter><Trash /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: "Restore Bank" }));
  await vi.waitFor(() => expect(useFeedback.getState().toasts.map(({ text }) => text)).toEqual(["Restored, with its vault “Family”"]));
  expect(screen.queryByRole("button", { name: "Restore Family" })).toBeNull();
});

it("clean-up deletes only what is in the trash for longer than the chosen days", async () => {
  await trashedVault("Old", ["Old item"], 31);
  await trashedVault("New", ["New item"], 29);
  const home = await DatabaseService.createVault(ANN, "Home", "User", key);
  await DatabaseService.createItem(home.id, login("In use"), key);
  const single = await DatabaseService.createItem(home.id, login("Old single"), key);
  await DatabaseService.deleteItem(single.id);
  row("items", single.id)!.deleted_at = new Date(Date.now() - 31 * DAY).toISOString();

  await trash().cleanupExpiredTrash(30);
  await trash().loadTrash();
  expect(trash().deletedVaults.map(({ name }) => name)).toEqual(["New"]);
  expect(trash().deletedItems.map(({ name }) => name)).toEqual(["New item"]);
  expect(await visible()).toEqual(["In use"]);
  expect(await visibleVaults()).toEqual(["Home"]);
  expect(server.rows("vaults")).toHaveLength(2);
  expect(server.rows("items")).toHaveLength(2);
});

it("clean-up deletes nothing when it is turned off, or of another user", async () => {
  await trashedVault("Old", ["Old item"], 400);
  await trash().cleanupExpiredTrash(0);
  expect(server.rows("items")).toHaveLength(1);
  unlock("user-2");
  await trash().cleanupExpiredTrash(30);
  expect(server.rows("items")).toHaveLength(1);
  expect(server.rows("vaults")).toHaveLength(1);
});
