import { beforeEach, expect, it, vi } from "vitest";
import { login, resetApp, unlock } from "./helpers";
import { server } from "./fakeSupabase";
import EncryptionService from "../src/services/encryption";
import ShareEncryptionService from "../src/services/shareEncryption";
import SyncService from "../src/services/syncService";
import { buildVaultShare } from "../src/services/vaultShare";
import { useItemStore } from "../src/stores/itemStore";
import { useVaultStore } from "../src/stores/vaultStore";
import { parseShareLink } from "../src/utils/shareLink";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(resetApp);

it("reads normal links and links encoded by a scanner", () => {
  const key = "a+b/c9==";
  const wanted = { token: "tok1", key };
  expect(parseShareLink(`https://x.app/#/share/tok1#${key}`)).toEqual(wanted);
  expect(parseShareLink(`https://x.app/#/share/tok1%23${key}`)).toEqual(wanted);
  expect(parseShareLink("https://x.app/#/share/tok1%23a%2Bb%2Fc9%3D%3D")).toEqual(wanted);
  expect(parseShareLink("https://x.app/#/share/tok1")).toEqual({ token: "tok1", key: null });
  expect(parseShareLink("https://x.app/#/vaults")).toEqual({ token: null, key: null });
});

it("puts the items of the vault, and only those, in a vault share", async () => {
  const key = unlock();
  await useVaultStore.getState().createVault("Family", "home");
  await SyncService.processSyncQueue();
  const vault = useVaultStore.getState().vaults.find((v) => v.name === "Family")!;
  await expect(buildVaultShare(vault, key)).rejects.toThrow("no items");

  const { createItem, deleteItem } = useItemStore.getState();
  await createItem(vault.id, login("Netflix"));
  await createItem("other-vault", login("Private"));
  const trashed = await createItem(vault.id, login("Trashed"));
  await deleteItem(trashed.id);
  await SyncService.processSyncQueue();
  server.onWrite = () => ({ code: "500", message: "down" });
  await createItem(vault.id, login("Unsynced"));
  await SyncService.processSyncQueue();

  const shareKey = await ShareEncryptionService.generateShareKey();
  const sent = await ShareEncryptionService.encryptForShare(
    await buildVaultShare(vault, key), shareKey
  );
  const seen = await ShareEncryptionService.decryptShare<any>(sent, shareKey);
  expect(seen.name).toBe("Family");
  expect(seen.items.map((i: any) => i.name).sort()).toEqual(["Netflix", "Unsynced"]);
  expect(seen.items[0].data.password).toBe("s3cret-pw");
});

it("encrypts a large share", async () => {
  const key = EncryptionService.generateKey();
  const big = "x".repeat(1_000_000);
  expect(await EncryptionService.decrypt(await EncryptionService.encrypt(big, key), key)).toBe(big);
});
