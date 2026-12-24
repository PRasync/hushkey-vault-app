import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { login, resetApp, unlock } from "./helpers";
import { network } from "./setup";
import { server } from "./fakeSupabase";
import AttachmentsService from "../src/services/attachmentsService";
import BackupService from "../src/services/backupService";
import DatabaseService from "../src/services/database";
import HushKeyBackupService from "../src/services/hushkeyBackup";
import SyncService from "../src/services/syncService";
import { useAuthStore } from "../src/stores/auth";
import { useItemStore } from "../src/stores/itemStore";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.spyOn(console, "error").mockImplementation(() => {});

const PIN = "123456";
const PASSWORD = "zip-password";
const PHOTO = Uint8Array.from({ length: 300_000 }, (_, i) => (i * 7919) % 251);
const LETTER = new TextEncoder().encode("Dear Zoë\n".repeat(500));

const file = (name: string, type: string, content: Uint8Array) =>
  new File([content], name, { type });
const fixture = (name: string) => new Blob([readFileSync(`tests/fixtures/${name}`)]);
const restoreAll = (data: any) => BackupService.restore(data, data.items);

/** Fill an account with some of everything */
async function fillAccount(userId = "user-1") {
  const key = unlock(userId);
  const family = await DatabaseService.createVault(userId, "Family", "User", key, "ours", "a note");
  await DatabaseService.createVault(userId, "Empty", "Shield", key);
  const bills = await DatabaseService.createCategory(userId, "Bills", "bg-red-500", key);
  await DatabaseService.createCategory(userId, "Unused", "bg-blue-500", key);
  const at = "2026-01-02T03:04:05.000Z";
  const bank = await DatabaseService.createItem(family.id, {
    vaultId: family.id, categoryId: bills.id, type: "LOGIN", name: "Bank", isFavorite: true, folder: "Money",
    notes: 'line 1\nline 2, "quoted"', lastUpdated: at,
    data: { username: "joe", password: 'p,"w', totp: "ABC", passwordExpiryInterval: 90 },
  } as any, key);
  await DatabaseService.createItem(family.id, {
    vaultId: family.id, type: "SSH_KEY", name: "Key", lastUpdated: at,
    data: { host: "h", username: "u", privateKey: "-----\n\nabc\n-----", totp: "X" },
  } as any, key);
  const trashed = await DatabaseService.createItem(family.id, login("Trashed"), key);
  await DatabaseService.deleteItem(trashed.id);
  await AttachmentsService.uploadFile(file("photo.png", "image/png", PHOTO), bank.id, userId, key);
  await AttachmentsService.uploadFile(file("a/b.txt", "text/plain", LETTER), bank.id, userId, key);
  return { key, family, bank };
}

/** Read an account back in a form that does not depend on ids */
async function readAccount(userId: string, key: Uint8Array) {
  const vaults = await DatabaseService.getVaults(userId, key);
  const categories = await DatabaseService.getCategories(userId, key);
  const items = await DatabaseService.getAllItems(userId, key);
  const rows = server.rows("file_attachments");
  return {
    vaults: vaults.map(({ name, icon, description, notes }) => ({ name, icon, description, notes }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    categories: categories.map(({ name, color }) => ({ name, color }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    items: await Promise.all(items.map(async ({ id, vaultId, categoryId, ...item }) => ({
      ...item,
      vault: vaults.find((v) => v.id === vaultId)?.name,
      category: categories.find((c) => c.id === categoryId)?.name,
      files: (await Promise.all(rows.filter((row) => row.item_id === id).map(async (row) => {
        const { fileName, blob } = await AttachmentsService.downloadFile(row.id, key);
        return `${fileName} ${blob.type} ${new Uint8Array(await blob.arrayBuffer()).join()}`;
      }))).sort(),
    }))),
  };
}

/** Continue as a new user with a different key and an empty account */
async function newAccount() {
  await resetApp();
  server.checkLinks = true;
  return unlock("user-2");
}

beforeEach(async () => {
  await resetApp();
  server.checkLinks = true;
});

describe.each([
  ["hkb", (blob: Blob) => HushKeyBackupService.read(blob, PIN)],
  ["zip", (blob: Blob) => BackupService.readEncryptedZip(blob, PASSWORD)],
  ["raw_zip", (blob: Blob) => BackupService.readRawZip(blob)],
] as const)("%s backup", (format, read) => {
  it("brings back vaults, categories, items and files in an empty account", async () => {
    const { key, family } = await fillAccount();
    // One more item that the server does not have yet
    server.onWrite = (table) => (table === "items" ? { code: "500", message: "down" } : null);
    await useItemStore.getState().createItem(family.id, login("Unsynced"));
    await SyncService.processSyncQueue();

    const { blob, missingFiles } = await BackupService.createBackup({
      format, pin: PIN, password: PASSWORD,
    });
    expect(missingFiles).toEqual([]);
    server.onWrite = null;
    await SyncService.processSyncQueue();
    const before = await readAccount("user-1", key);
    expect(before.items).toHaveLength(3);
    expect(before.items[0].files).toHaveLength(2);
    expect(before.items[0].folder).toBe("Money");

    const newKey = await newAccount();
    const result = await restoreAll(await read(blob));
    expect(result).toEqual({ vaults: 2, categories: 2, items: 3, files: 2, failed: [] });
    const after = await readAccount("user-2", newKey);
    // An item that was never synced has no date of its own
    const noDate = (account: any) =>
      account.items.map((i: any) => (i.name === "Unsynced" ? { ...i, lastUpdated: 0 } : i));
    expect(noDate(after)).toEqual(noDate(before));
    expect({ ...after, items: 0 }).toEqual({ ...before, items: 0 });
  });
});

it("holds no readable data in encrypted backups", async () => {
  await fillAccount();
  for (const format of ["hkb", "zip"] as const) {
    const { blob } = await BackupService.createBackup({ format, pin: PIN, password: PASSWORD });
    const zip = await (await import("jszip")).default.loadAsync(await blob.arrayBuffer());
    for (const entry of Object.values(zip.files)) {
      if (entry.dir) continue;
      const text = `${entry.name} ${await entry.async("string")}`;
      for (const secret of ["Family", "Bills", "Money", "photo.png", "Dear Zo", 'p,"w']) {
        expect(text).not.toContain(secret);
      }
    }
  }
});

it("refuses a wrong PIN, a wrong password and a damaged file", async () => {
  await fillAccount();
  const hkb = (await BackupService.createBackup({ format: "hkb", pin: PIN })).blob;
  const zip = (await BackupService.createBackup({ format: "zip", password: PASSWORD })).blob;
  await expect(HushKeyBackupService.read(hkb, "000000")).rejects.toThrow("Invalid PIN");
  await expect(BackupService.readEncryptedZip(zip, "nope")).rejects.toThrow("Wrong password");
  await expect(HushKeyBackupService.read(hkb.slice(0, 5000), PIN)).rejects.toThrow("damaged");
  await expect(HushKeyBackupService.read(new Blob(["hello"]), PIN)).rejects.toThrow("not a HushKey backup");
});

it("opens backups made by version 1.1.9", async () => {
  const newKey = await newAccount();
  const raw = await BackupService.readRawZip(fixture("v1.1.9-raw.zip"));
  const encrypted = await BackupService.readEncryptedZip(
    fixture("v1.1.9-encrypted.zip"), PASSWORD
  );
  const hkb = await HushKeyBackupService.read(fixture("v1.1.9.hkb"), PIN);
  expect(await BackupService.isEncryptedZip(fixture("v1.1.9-encrypted.zip"))).toBe(true);
  expect(await BackupService.isEncryptedZip(fixture("v1.1.9-raw.zip"))).toBe(false);

  expect(hkb.items).toHaveLength(10);
  const data = (backup: any) =>
    Object.fromEntries(backup.items.map((i: any) => [i.name, { notes: i.notes, ...i.data }]));
  expect(data(raw)).toEqual(data(hkb));
  expect(data(encrypted)).toEqual(data(hkb));

  expect((await restoreAll(raw)).failed).toEqual([]);
  expect((await restoreAll(encrypted)).failed).toEqual([]);
  const { vaults, items } = await readAccount("user-2", newKey);
  expect(vaults.map((v) => v.name)).toEqual(["Family", expect.stringMatching(/^Imported /)]);
  expect(items.filter((i) => i.vault === "Family" && i.category === "Bills")).toHaveLength(10);
});

it("changes nothing that is already in the account", async () => {
  const { key } = await fillAccount();
  const before = await readAccount("user-1", key);
  const { blob } = await BackupService.createBackup({ format: "hkb", pin: PIN });
  const result = await restoreAll(await HushKeyBackupService.read(blob, PIN));
  expect(result).toEqual({ vaults: 2, categories: 0, items: 2, files: 2, failed: [] });

  const after = await readAccount("user-1", key);
  expect(after.categories).toEqual(before.categories);
  expect(after.items.filter((i) => i.vault === "Family")).toEqual(before.items);
  expect(after.vaults.map((v) => v.name)).toEqual([
    "Empty", expect.stringMatching(/^Empty \(restored /),
    "Family", expect.stringMatching(/^Family \(restored /),
  ]);
});

it("restores only the chosen items, with their vault and category", async () => {
  await fillAccount();
  const { blob } = await BackupService.createBackup({ format: "hkb", pin: PIN });
  await newAccount();
  const data = await HushKeyBackupService.read(blob, PIN);
  const result = await BackupService.restore(data, data.items.filter((i) => i.name === "Bank"));
  expect(result).toEqual({ vaults: 1, categories: 1, items: 1, files: 2, failed: [] });
});

it("names every item and file that could not be saved or read", async () => {
  const { bank } = await fillAccount();
  // One stored file is gone
  const lost = server.rows("file_attachments").find((row) => row.mime_type === "image/png")!;
  server.files.delete(lost.file_data_encrypted);
  const { blob, missingFiles } = await BackupService.createBackup({ format: "hkb", pin: PIN });
  expect(missingFiles).toEqual([`photo.png (${bank.name})`]);

  await newAccount();
  const data = await HushKeyBackupService.read(blob, PIN);
  server.onWrite = (_table, _op, values) =>
    values.type === "SSH_KEY" ? { code: "500", message: "down" } : null;
  data.contents.clear();
  const result = await restoreAll(data);
  expect(result.items).toBe(1);
  expect(result.failed.sort()).toEqual(["File a/b.txt (Bank)", "Key"]);
});

it("backs up and restores more than 1000 items", async () => {
  const key = unlock();
  const vault = await DatabaseService.createVault("user-1", "Big", "Folder", key);
  await Promise.all(Array.from({ length: 1205 }, (_, i) =>
    DatabaseService.createItem(vault.id, login(`Item ${i}`), key)));
  const { blob } = await BackupService.createBackup({ format: "hkb", pin: PIN });
  const newKey = await newAccount();
  expect((await restoreAll(await HushKeyBackupService.read(blob, PIN))).items).toBe(1205);
  const names = (await DatabaseService.getAllItems("user-2", newKey)).map((i) => i.name);
  expect(new Set(names).size).toBe(1205);
});

it("finishes a backup when the vault locks halfway", async () => {
  await fillAccount();
  server.beforeReply = () => {
    if (server.writes.length === 0) return;
    useAuthStore.getState().masterKey?.fill(0);
  };
  const { blob, missingFiles } = await BackupService.createBackup({ format: "hkb", pin: PIN });
  expect(missingFiles).toEqual([]);
  expect((await HushKeyBackupService.read(blob, PIN)).contents.size).toBe(2);
});

it("says so when offline", async () => {
  await fillAccount();
  network.online = false;
  await expect(BackupService.createBackup({ format: "hkb", pin: PIN })).rejects.toThrow("offline");
});
