import { beforeEach, expect, it, vi } from "vitest";
import { openDatabase } from "./database";
import { resetApp } from "./helpers";
import { network } from "./setup";
import { supabase } from "./fakeSupabase";
import DeviceKeys from "../src/services/deviceKeys";
import { newRecoveryCode } from "../src/services/vaultKey";
import { useAuthStore } from "../src/stores/auth";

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
/** What someone would do to get around the limit in the browser */
const resetBrowserLimit = () => localStorage.removeItem("hushkey-rate-limit");
let sql: Awaited<ReturnType<typeof openDatabase>>;
let user: string;
const count = async () =>
  (await sql.rows("SELECT failed_pin_attempts AS n, pin_locked_until > NOW() AS locked FROM user_profiles"))[0];
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(async () => {
  await resetApp();
  localStorage.clear();
  await DeviceKeys.clear();
  (supabase as any).functions = { invoke: async () => ({ error: null }) };
  useAuthStore.setState({ user: null, masterKey: null, isUnlocked: false, account: "unknown",
    hasPin: false, protect: null, deviceSetup: null });

  await auth().signUp("a@example.com", "Passw0rd!x");
  await auth().createVault("Ann", PASS, newRecoveryCode());
  await auth().setDevicePin(PIN);
  auth().finishDeviceSetup();
  await auth().lock();

  // The app talks to the real database functions
  user = auth().user!.id;
  sql = await openDatabase();
  await sql.rows("INSERT INTO auth.users VALUES ($1)", [user]);
  await sql.as(user, "INSERT INTO user_profiles (user_id, salt) VALUES ($1, 'x')", [user]);
  vi.spyOn(supabase, "rpc").mockImplementation(async (name) => {
    try {
      const [row] = await sql.as(auth().user!.id, `SELECT ${name}() AS data`);
      return { data: row?.data ?? null, error: null };
    } catch (error) {
      return { data: null, error };
    }
  });
});

const wrong = async () => {
  resetBrowserLimit();
  return auth().unlockWithPin("000111").then(() => "opened", (error) => error.message);
};

it("locks the PIN after 5 wrong tries, also when the browser is reset each time", async () => {
  const answers = [];
  for (let i = 0; i < 6; i++) answers.push(await wrong());
  expect(answers).toEqual([
    ...[4, 3, 2, 1, 0].map((left) => `Wrong PIN. ${left} attempts remaining.`),
    "Too many wrong PINs. Try again in 15 minutes.",
  ]);
  resetBrowserLimit();
  await expect(auth().unlockWithPin(PIN)).rejects.toThrow("Too many wrong PINs"); // even the right one
  expect(auth().isUnlocked).toBe(false);

  await sql.rows("UPDATE user_profiles SET pin_locked_until = NOW() - INTERVAL '1 second'");
  expect(await wrong()).toBe("Wrong PIN. 4 attempts remaining.");
  resetBrowserLimit();
  await auth().unlockWithPin(PIN);
  expect(auth().isUnlocked).toBe(true);
});

it("starts again after a correct PIN", async () => {
  for (let round = 0; round < 3; round++) {
    await wrong(); await wrong(); await wrong();
    expect((await count()).n).toBe(3);
    resetBrowserLimit();
    await auth().unlockWithPin(PIN);
    await settled();
    expect(await count()).toEqual({ n: 0, locked: null });
    await auth().lock();
  }
});

it("lets the passphrase in while the PIN is locked, and frees the PIN", async () => {
  for (let i = 0; i < 5; i++) await wrong();
  expect((await count()).locked).toBe(true);
  resetBrowserLimit(); // another device
  await auth().unlockWithPassphrase(PASS);
  await settled();
  expect(auth().isUnlocked).toBe(true);
  expect((await count()).n).toBe(0);
});

it("also limits the PIN question in the settings", async () => {
  await auth().unlockWithPin(PIN);
  await settled();
  for (let i = 0; i < 5; i++) {
    resetBrowserLimit();
    await expect(auth().checkPin("000111")).rejects.toThrow("Wrong PIN");
  }
  resetBrowserLimit();
  await expect(auth().changePin(PIN, "135791")).rejects.toThrow("Too many wrong PINs");
});

it("still unlocks offline, without the script, and when the server is slow", async () => {
  network.online = false;
  await auth().unlockWithPin(PIN);
  expect(auth().isUnlocked).toBe(true);
  expect(supabase.rpc).not.toHaveBeenCalled();
  network.online = true;

  await auth().lock();
  vi.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { message: "function not found" } });
  await auth().unlockWithPin(PIN);
  expect(auth().isUnlocked).toBe(true);

  await auth().lock();
  vi.mocked(supabase.rpc).mockReturnValue(new Promise(() => {}));
  await auth().unlockWithPin(PIN); // after 3 seconds
  expect(auth().isUnlocked).toBe(true);
}, 10_000);

it("does not let a user change the count, or delete the profile", async () => {
  await wrong(); await wrong();
  await sql.as(user, "UPDATE user_profiles SET failed_pin_attempts = 0, avatar = 'A'");
  expect((await count()).n).toBe(2);
  expect((await sql.rows("SELECT avatar FROM user_profiles"))[0].avatar).toBe("A"); // the rest still works
  await expect(sql.as(user, "DELETE FROM user_profiles")).rejects.toThrow("permission denied");
  expect((await count()).n).toBe(2);

  // Nobody else can lock this account
  const other = crypto.randomUUID();
  await sql.rows("INSERT INTO auth.users VALUES ($1)", [other]);
  expect((await sql.as(other, "SELECT start_pin_attempt() AS a"))[0].a).toBeNull();
  await expect(sql.as(null, "SELECT start_pin_attempt()")).rejects.toThrow("permission denied");
  expect((await count()).n).toBe(2);
  await sql.rows("DELETE FROM auth.users WHERE id = $1", [user]);
  expect(await sql.rows("SELECT * FROM user_profiles")).toEqual([]);
});
