import { beforeEach, expect, it, vi } from "vitest";
import { login, resetApp, unlock } from "./helpers";
import { server, supabase } from "./fakeSupabase";
import AttachmentsService from "../src/services/attachmentsService";
import DatabaseService from "../src/services/database";
import { useTrashStore } from "../src/stores/trashStore";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.spyOn(console, "error").mockImplementation(() => {});

const ANN = "11111111-1111-4111-8111-111111111111";
const trash = () => useTrashStore.getState();
let key: Uint8Array;

beforeEach(async () => {
  await resetApp();
  server.checkLinks = true;
  key = unlock(ANN);
});

async function itemWithFile(name: string, vaultId?: string) {
  vaultId ??= (await DatabaseService.createVault(ANN, name, "User", key)).id;
  const item = await DatabaseService.createItem(vaultId, login(name), key);
  const text = new File([`file of ${name}`], `${name}.txt`, { type: "text/plain" });
  // jsdom files cannot read themselves
  text.arrayBuffer = async () => new TextEncoder().encode(`file of ${name}`).buffer as ArrayBuffer;
  const file = await AttachmentsService.uploadFile(text, item.id, ANN, key);
  return { vaultId, item, file };
}
const stored = () => server.files.size;
const readable = async (id: string) => {
  const row = server.rows("file_attachments").find((file) => file.id === id)!;
  return new TextDecoder().decode(await AttachmentsService.readContent(row.file_data_encrypted, key));
};

it("keeps the file of a trashed item, and removes it when it is deleted forever", async () => {
  const a = await itemWithFile("a");
  const b = await itemWithFile("b", a.vaultId);
  await DatabaseService.deleteItem(a.item.id);
  expect(stored()).toBe(2);

  await trash().permanentDeleteItem(a.item.id);
  expect(stored()).toBe(1);
  expect(await readable(b.file.id)).toBe("file of b");
});

it("removes files with their vault, and when the trash is emptied", async () => {
  const kept = await itemWithFile("kept");
  const vault = await itemWithFile("vault");
  await trash().permanentDeleteVault(vault.vaultId);
  expect(stored()).toBe(1);

  const gone = await itemWithFile("gone");
  useTrashStore.setState({ deletedItems: [gone.item], deletedVaults: [] });
  await trash().emptyTrash();
  expect(stored()).toBe(1);
  expect(await readable(kept.file.id)).toBe("file of kept");
});

it("keeps the item when the storage refuses, so that a second try works", async () => {
  const { item } = await itemWithFile("a");
  const from = vi.spyOn(supabase.storage, "from").mockReturnValue({
    remove: async () => ({ data: null, error: { message: "storage down" } }),
  } as any);
  await expect(trash().permanentDeleteItem(item.id)).rejects.toMatchObject({ message: "storage down" });
  expect(server.rows("items")).toHaveLength(1);
  from.mockRestore();
  await trash().permanentDeleteItem(item.id);
  expect(server.rows("items")).toEqual([]);
  expect(stored()).toBe(0);
});

it("deletes an item without a file, and one whose file is gone already", async () => {
  const vault = await DatabaseService.createVault(ANN, "v", "User", key);
  const plain = await DatabaseService.createItem(vault.id, login("plain"), key);
  await trash().permanentDeleteItem(plain.id);
  const { item } = await itemWithFile("a", vault.id);
  server.files.clear();
  await trash().permanentDeleteItem(item.id);
  expect(server.rows("items")).toEqual([]);
});

it("clears all data and files, and says when it could not", async () => {
  await itemWithFile("a");
  await DatabaseService.clearAllUserData(ANN);
  expect(stored()).toBe(0);
  server.onWrite = (table) => (table === "vaults" ? { message: "refused" } : null);
  await expect(DatabaseService.clearAllUserData(ANN)).rejects.toMatchObject({ message: "refused" });
});

it("deletes an account only through the server", async () => {
  await itemWithFile("a");
  const invoke = vi.fn().mockResolvedValue({ error: { message: "down" } });
  (supabase as any).functions = { invoke };
  await expect(DatabaseService.deleteUserAccount(ANN)).rejects.toMatchObject({ message: "down" });
  expect(server.rows("vaults")).toHaveLength(1); // nothing is half deleted
});
