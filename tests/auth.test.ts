import { beforeEach, describe, expect, it, vi } from "vitest";
import { login, resetApp } from "./helpers";
import { network } from "./setup";
import { server } from "./fakeSupabase";
import DatabaseService from "../src/services/database";
import DeviceKeys from "../src/services/deviceKeys";
import EncryptionService from "../src/services/encryption";
import { newRecoveryCode, newVaultKey } from "../src/services/vaultKey";
import { useFeedback } from "../src/stores/feedback";
import { useAuthStore } from "../src/stores/auth";
import { viewOf } from "../src/hooks/useAuthRedirect";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
// Weak and fast. vaultKey.test.ts uses the real settings.
vi.mock("../src/services/argon2", async (original) => ({
  ...(await original<typeof import("../src/services/argon2")>()),
  KDF_PARAMS: { m: 64, t: 1, p: 1 },
}));
vi.spyOn(console, "error").mockImplementation(() => {});
vi.spyOn(console, "warn").mockImplementation(() => {});

const PIN = "246810";
const PASS = "my dog eats blue socks";
const auth = () => useAuthStore.getState();
const view = () => viewOf(auth());
const profile = () => server.rows("user_profiles")[0];
const down = () => ({ code: "500", message: "server down" });
/** Wait times between tries are not what these tests are about */
const noWait = () => localStorage.removeItem("hushkey-rate-limit");

async function addItem(name = "Bank") {
  const id = auth().user!.id;
  const vault = await DatabaseService.createVault(id, "Family", "User", auth().masterKey!);
  await DatabaseService.createItem(vault.id, login(name), auth().masterKey!);
}
const readItems = async () =>
  (await DatabaseService.getAllItems(auth().user!.id, auth().masterKey!)).map((i) => i.data.password);

/** Close and open the app on the same device */
async function reload() {
  auth().masterKey?.fill(0);
  useAuthStore.setState({
    masterKey: null, isUnlocked: false, isLoading: true, protect: null, deviceSetup: null,
    hasPin: false, hasBiometric: false,
  });
  await auth().hydrate();
}

async function newDevice() {
  await DeviceKeys.clear();
  localStorage.clear();
  useAuthStore.setState({ user: null, account: "unknown" });
  await reload();
}

async function newUser(code = newRecoveryCode()) {
  await auth().signUp("a@example.com", "Passw0rd!x");
  await auth().createVault("Ann", PASS, code);
  await auth().setDevicePin(PIN);
  auth().finishDeviceSetup();
  return code;
}

/** An account as version 1.1.10 left it, with one item */
async function oldUser() {
  const id = "user-1";
  const salt = EncryptionService.generateSalt();
  const key = await EncryptionService.deriveMasterKey(PIN, salt);
  server.sessionUserId = id;
  server.rows("user_profiles").push({
    id, user_id: id, salt, pin_verification: await EncryptionService.createPinVerification(key),
    name_encrypted: await EncryptionService.encrypt("Old Ann", key),
  });
  const vault = await DatabaseService.createVault(id, "Family", "User", key);
  await DatabaseService.createItem(vault.id, login("Bank", "old-pw"), key);
  await reload();
}

beforeEach(async () => {
  await resetApp();
  localStorage.clear();
  await DeviceKeys.clear();
  useAuthStore.setState({
    user: null, masterKey: null, isUnlocked: false, isLoading: true, account: "unknown",
    hasPin: false, hasBiometric: false, protect: null, deviceSetup: null, failedAttempts: 0,
  });
});

describe("a new user", () => {
  it("goes through setup in the right order and gets back in with the PIN", async () => {
    await auth().signUp("a@example.com", "Passw0rd!x");
    expect(view()).toBe("setup");
    expect(server.rows("user_profiles")).toEqual([]);

    await auth().createVault("Ann", PASS, newRecoveryCode());
    expect(view()).toBe("device");
    await auth().setDevicePin(PIN);
    expect(view()).toBe("device"); // biometrics and samples
    auth().finishDeviceSetup();
    expect(view()).toBe("app");
    expect(auth().protect).toBeNull();
    await addItem();

    // Nothing on the server depends on the PIN
    expect(profile().salt ?? null).toBeNull();
    expect(profile().pin_verification ?? null).toBeNull();
    expect(JSON.stringify(profile())).not.toMatch(/Ann|blue socks|246810/);

    await auth().lock();
    expect(view()).toBe("login");
    await expect(auth().unlockWithPin("000111")).rejects.toThrow("Wrong PIN. 4 attempts");
    noWait();
    await auth().unlockWithPin(PIN);
    expect(view()).toBe("app");
    expect(auth().user!.name).toBe("Ann");
    expect(await readItems()).toEqual(["s3cret-pw"]);
  });

  it("starts setup again when it stopped before the vault was saved", async () => {
    await auth().signUp("a@example.com", "Passw0rd!x");
    await reload();
    expect(view()).toBe("setup");
  });

  it("continues after the app was closed before the PIN was set", async () => {
    await auth().signUp("a@example.com", "Passw0rd!x");
    await auth().createVault("Ann", PASS, newRecoveryCode());
    await reload();
    expect([view(), auth().account, auth().hasPin]).toEqual(["login", "ready", false]);
    await auth().unlockWithPassphrase(PASS);
    expect(view()).toBe("device");
    await auth().setDevicePin(PIN);
    auth().finishDeviceSetup();
    expect(view()).toBe("app");
  });

  it("can try again when saving failed, or when only the answer was lost", async () => {
    await auth().signUp("a@example.com", "Passw0rd!x");
    server.onWrite = down;
    await expect(auth().createVault("Ann", PASS, newRecoveryCode())).rejects.toBeTruthy();
    expect(view()).toBe("setup");

    server.onWrite = null;
    server.onRead = down; // saved, but it cannot be checked
    await expect(auth().createVault("Ann", PASS, newRecoveryCode())).rejects.toThrow("Cannot reach");
    expect(view()).toBe("setup");

    server.onRead = null;
    const code = newRecoveryCode();
    await auth().createVault("Ann", PASS, code);
    await addItem();
    await newDevice();
    await auth().unlockWithRecoveryCode(code);
    expect(await readItems()).toEqual(["s3cret-pw"]);
  });

  it("completes a profile that version 1.1.10 left half finished", async () => {
    server.sessionUserId = "user-1";
    server.rows("user_profiles").push({ user_id: "user-1", salt: "abc", pin_verification: null, passphrase_key: null });
    await reload();
    expect(view()).toBe("setup");
    await auth().createVault("Ann", PASS, newRecoveryCode());
    expect(profile().salt).toBeNull();
    expect(view()).toBe("device");
  });
});

describe("setup never touches an existing vault", () => {
  it("does not start when the server gives no answer", async () => {
    await newUser();
    server.onRead = down;
    await newDevice();
    expect([view(), auth().account]).toEqual(["login", "unknown"]);
    server.onRead = null;
    await auth().loadAccount();
    expect([view(), auth().account]).toEqual(["login", "ready"]);
  });

  it.each(["ready", "legacy"])("keeps the keys of a %s account", async (kind) => {
    if (kind === "ready") await newUser();
    else await oldUser();
    await auth().lock();
    const before = structuredClone(profile());
    useAuthStore.setState({ account: "new", hasPin: false });
    await expect(auth().createVault("Eve", "another good passphrase", newRecoveryCode()))
      .rejects.toThrow("already has a vault");
    expect(profile()).toEqual(before);
    expect([view(), auth().account]).toEqual(["login", kind]);
  });
});

describe("an account from version 1.1.10", () => {
  it("opens with the same PIN, then moves to the passphrase without losing data", async () => {
    await oldUser();
    expect([view(), auth().account]).toEqual(["login", "legacy"]);
    await auth().unlockWithPin(PIN);
    expect(view()).toBe("protect");
    expect(await readItems()).toEqual(["old-pw"]);

    auth().postponeUpgrade();
    expect(view()).toBe("app");
    await auth().lock();
    await auth().unlockWithPin(PIN);
    expect(view()).toBe("protect"); // asks again

    const code = newRecoveryCode();
    await auth().protectVault(PASS, code);
    expect(view()).toBe("app");
    expect([profile().salt, profile().pin_verification]).toEqual([null, null]);

    await auth().lock();
    await auth().unlockWithPin(PIN);
    expect(view()).toBe("app");
    expect(auth().user!.name).toBe("Old Ann");
    expect(await readItems()).toEqual(["old-pw"]);

    await newDevice();
    await expect(auth().unlockWithPin(PIN)).rejects.toThrow("Use your passphrase");
    await auth().unlockWithPassphrase(PASS);
    expect(await readItems()).toEqual(["old-pw"]);
    await newDevice();
    await auth().unlockWithRecoveryCode(code);
    expect(await readItems()).toEqual(["old-pw"]);
  });

  it.each([
    ["saving", () => { server.onWrite = down; }],
    ["checking the saved key", () => {
      let reads = 0;
      server.onRead = (table) => (table === "user_profiles" && ++reads === 2 ? down() : null);
    }],
  ])("still opens with the PIN on a new device when %s failed", async (_step, breakIt) => {
    await oldUser();
    await auth().unlockWithPin(PIN);
    breakIt();
    await expect(auth().protectVault(PASS, newRecoveryCode())).rejects.toBeTruthy();
    expect(profile().salt).toBeTruthy();
    server.onWrite = server.onRead = null;

    await newDevice();
    await auth().unlockWithPin(PIN);
    expect(await readItems()).toEqual(["old-pw"]);
    // and the move can be done again
    await auth().protectVault("another good passphrase", newRecoveryCode());
    await newDevice();
    await auth().unlockWithPassphrase("another good passphrase");
    expect(await readItems()).toEqual(["old-pw"]);
  });

  it("keeps the passphrase that another device set first", async () => {
    await oldUser();
    await auth().unlockWithPin(PIN);
    await auth().protectVault(PASS, newRecoveryCode());
    useAuthStore.setState({ account: "legacy", protect: "upgrade" });
    const before = structuredClone(profile());
    await auth().protectVault("another good passphrase", newRecoveryCode());
    expect(useFeedback.getState().toasts.at(-1)?.text).toMatch("already set a passphrase");
    expect(profile()).toEqual(before);
    expect(view()).toBe("app");
  });

  it("does not count a missing connection as a wrong PIN", async () => {
    await oldUser();
    server.onRead = down;
    await expect(auth().unlockWithPin(PIN)).rejects.toThrow("Cannot reach the server");
    expect(auth().failedAttempts).toBe(0);
    server.onRead = null;
    await auth().unlockWithPin(PIN);
    expect(auth().isUnlocked).toBe(true);
  });

  it("drops the vault key copy that older versions kept in the browser", async () => {
    localStorage.setItem("hushkey-auth", JSON.stringify({
      version: 0,
      state: { user: { id: "user-1", email: "a@example.com" }, wrappedMasterKey: "old-copy", hasPinSet: true },
    }));
    await useAuthStore.persist.rehydrate();
    expect(auth().user!.id).toBe("user-1");
    useAuthStore.setState({ lastActivity: 1 }); // any change is saved
    expect(localStorage.getItem("hushkey-auth")).not.toContain("old-copy");
  });
});

describe("unlock methods", () => {
  it("unlocks with the PIN when offline", async () => {
    await newUser();
    network.online = false;
    server.onRead = down;
    await reload();
    expect(auth().hasPin).toBe(true);
    await auth().unlockWithPin(PIN);
    expect(view()).toBe("app");
  });

  it("asks for a new passphrase after recovery, and the old ones stop working", async () => {
    const oldCode = await newUser();
    await addItem();
    await newDevice();
    await auth().unlockWithRecoveryCode(oldCode.toLowerCase());
    expect(view()).toBe("protect");
    auth().postponeUpgrade();
    expect(view()).toBe("protect"); // cannot be skipped
    const code = newRecoveryCode();
    await auth().protectVault("another good passphrase", code);
    expect(view()).toBe("device");

    await newDevice();
    await expect(auth().unlockWithPassphrase(PASS)).rejects.toThrow("Wrong passphrase");
    noWait();
    await expect(auth().unlockWithRecoveryCode(oldCode)).rejects.toThrow("Wrong recovery code");
    noWait();
    await auth().unlockWithPassphrase("another good passphrase");
    expect(await readItems()).toEqual(["s3cret-pw"]);
  });

  it("changes the PIN, passphrase and recovery code, only with the right PIN", async () => {
    await newUser();
    await addItem();
    const before = structuredClone(profile());
    await expect(auth().changePin("000111", "135791")).rejects.toThrow("Wrong PIN");
    noWait();
    await expect(auth().changePassphrase("000111", "another good passphrase")).rejects.toThrow("Wrong PIN");
    noWait();
    await expect(auth().changeRecoveryCode("000111", newRecoveryCode())).rejects.toThrow("Wrong PIN");
    noWait();
    expect(profile()).toEqual(before);

    const code = newRecoveryCode();
    await auth().changePin(PIN, "135791");
    await auth().changePassphrase("135791", "another good passphrase");
    await auth().changeRecoveryCode("135791", code);
    await auth().lock();
    await expect(auth().unlockWithPin(PIN)).rejects.toThrow("Wrong PIN");
    noWait();
    await auth().unlockWithPin("135791");
    for (const open of [
      () => auth().unlockWithPassphrase("another good passphrase"),
      () => auth().unlockWithRecoveryCode(code),
    ]) {
      await newDevice();
      await open();
      expect(await readItems()).toEqual(["s3cret-pw"]);
    }
  });

  it("sets a new PIN with the passphrase when the PIN is forgotten", async () => {
    await newUser();
    await auth().lock();
    await auth().unlockWithPassphrase(PASS);
    expect(view()).toBe("device");
    await auth().setDevicePin("135791");
    auth().finishDeviceSetup();
    await auth().lock();
    await auth().unlockWithPin("135791");
    expect(view()).toBe("app");
  });

  it("forgets the device on sign out", async () => {
    await newUser();
    const id = auth().user!.id;
    await auth().signOut();
    expect(await DeviceKeys.hasPin(id)).toBe(false);
    server.sessionUserId = id;
    await auth().signIn("a@example.com", "Passw0rd!x");
    expect([view(), auth().account, auth().hasPin]).toEqual(["login", "ready", false]);
  });

  it("does not open the PIN copy of another user, or without this browser's key", async () => {
    const key = newVaultKey();
    await DeviceKeys.savePin("user-1", PIN, key);
    expect(await DeviceKeys.openWithPin("user-1", PIN)).toEqual(key);
    await expect(DeviceKeys.openWithPin("user-2", PIN)).rejects.toThrow("No PIN");
    await (DeviceKeys as any).run("readwrite", (store: IDBObjectStore) => store.delete("device-key"));
    await expect(DeviceKeys.openWithPin("user-1", PIN)).rejects.toBeTruthy();
  });
});
