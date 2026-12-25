import { beforeEach, expect, it, vi } from "vitest";
import { openDatabase } from "./database";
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
const BOB = "22222222-2222-4222-8222-222222222222";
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
  await AttachmentsService.removeLeftoverFiles();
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

it("still deletes the item when the files cannot be removed now", async () => {
  const { item } = await itemWithFile("a");
  const rpc = vi.spyOn(supabase, "rpc").mockResolvedValue({ data: null, error: { message: "down" } });
  await trash().permanentDeleteItem(item.id);
  expect(server.rows("items")).toEqual([]);
  expect(stored()).toBe(1);
  rpc.mockRestore();
  await AttachmentsService.removeLeftoverFiles(); // the next unlock
  expect(stored()).toBe(0);
});

it("does not ask forever when the storage refuses", async () => {
  server.files.set(`${ANN}/x/y`, new Blob());
  const from = vi.spyOn(supabase.storage, "from").mockReturnValue({
    remove: async () => ({ data: [], error: null }),
  } as any);
  // The service keeps no bucket object, so the mock is used
  await expect(AttachmentsService.removeLeftoverFiles()).rejects.toThrow("did not remove");
  from.mockRestore();
});

it("clears all data and files, and says when it could not", async () => {
  await itemWithFile("a");
  await DatabaseService.clearAllUserData(ANN);
  await AttachmentsService.removeLeftoverFiles();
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

it("finds exactly the leftover files in a real database", async () => {
  const sql = await openDatabase();
  const id = () => crypto.randomUUID();
  await sql.rows("INSERT INTO auth.users VALUES ($1), ($2)", [ANN, BOB]);
  const vault = id(), bobVault = id(), item = id(), bobItem = id(), trashed = id(), removed = id();
  for (const [v, u] of [[vault, ANN], [bobVault, BOB]]) {
    await sql.rows("INSERT INTO vaults (id, user_id, name_encrypted, icon) VALUES ($1, $2, 'x', 'x')", [v, u]);
  }
  for (const [i, v] of [[item, vault], [bobItem, bobVault], [trashed, vault]]) {
    await sql.rows("INSERT INTO items (id, vault_id, type, data_encrypted) VALUES ($1, $2, 'LOGIN', 'x')", [i, v]);
  }
  await sql.rows("UPDATE items SET is_deleted = TRUE, deleted_at = NOW() WHERE id = $1", [trashed]);

  const file = async (path: string, age = "1 day", bucket = "hushkey-vault") =>
    sql.rows(`INSERT INTO storage.objects (bucket_id, name, created_at) VALUES ($1, $2, NOW() - INTERVAL '${age}')`, [bucket, path]);
  const attach = async (itemId: string, data: string, rowId = id()) =>
    sql.rows(`INSERT INTO file_attachments (id, item_id, name_encrypted, size_bytes, mime_type, file_data_encrypted)
      VALUES ($1, $2, 'x', 1, 'x', $3)`, [rowId, itemId, data]);
  const add = async (user: string, itemId: string) => {
    const path = `${user}/${itemId}/${id()}`;
    await file(path);
    await attach(itemId, path);
    return path;
  };
  const leftovers = async (user: string) =>
    (await sql.as(user, "SELECT leftover_files() AS path")).map((row) => row.path).sort();

  // Live files: normal, in the trash, and with an encrypted path
  const live = await add(ANN, item);
  await add(ANN, trashed);
  const old = id();
  await file(`${ANN}/${item}/${old}`);
  await attach(item, "encrypted-path", old);
  // An upload that is still running, and a file in another bucket
  const running = `${ANN}/${item}/${id()}`;
  await file(running, "5 minutes");
  await file(`${ANN}/${removed}/${id()}`, "1 day", "other");
  // Files of somebody else, one of them left over
  await add(BOB, bobItem);
  const bobs = `${BOB}/${removed}/${id()}`;
  await file(bobs);
  expect(await leftovers(ANN)).toEqual([]);

  // Left over: the item is gone (at once), or an upload never finished
  const gone = `${ANN}/${removed}/${id()}`;
  await file(gone, "1 second");
  const failed = `${ANN}/${item}/${id()}`;
  await file(failed, "2 hours");
  expect(await leftovers(ANN)).toEqual([gone, failed].sort());
  expect(await leftovers(BOB)).toEqual([bobs]);

  // Users see and remove only files in their own folder
  const names = async (user: string) => (await sql.as(user, "SELECT name FROM storage.objects")).length;
  expect([await names(ANN), await names(BOB)]).toEqual([6, 2]);
  expect(await sql.as(BOB, "DELETE FROM storage.objects WHERE name = $1 RETURNING id", [live])).toEqual([]);
  await expect(sql.as(BOB, "INSERT INTO storage.objects (bucket_id, name) VALUES ('hushkey-vault', $1)", [`${ANN}/a/b`]))
    .rejects.toThrow("row-level security");

  await sql.rows("DELETE FROM vaults WHERE id = $1", [vault]);
  expect(await leftovers(ANN)).toHaveLength(6);
  expect(await leftovers(ANN)).toContain(live);
  await expect(sql.as(null, "SELECT leftover_files()")).rejects.toThrow("permission denied");
});
