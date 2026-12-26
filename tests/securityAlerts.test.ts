import { existsSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openDatabase } from "./database";
import { resetApp } from "./helpers";
import { network } from "./setup";
import { server, supabase } from "./fakeSupabase";
import DeviceKeys from "../src/services/deviceKeys";
import { sendSecurityAlert, sendTestAlert } from "../src/services/securityAlerts";
import { newRecoveryCode } from "../src/services/vaultKey";
import { useAuthStore } from "../src/stores/auth";
import { describeDevice } from "../src/utils/device";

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

const auth = () => useAuthStore.getState();
const invoke = vi.fn();
(supabase as any).functions = { invoke };
const emails = () => invoke.mock.calls.map(([name, { body }]) => `${name}:${body.kind}`);
const bell = () => server.rows("app_notifications").map((n) => n.title);
const noWait = () => localStorage.removeItem("hushkey-rate-limit");
const setting = (values: object) => {
  server.tables.user_settings = [{ user_id: auth().user?.id ?? "user-1", ...values }];
};
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(async () => {
  await resetApp();
  localStorage.clear();
  await DeviceKeys.clear();
  invoke.mockReset().mockResolvedValue({ error: null });
  useAuthStore.setState({ user: null, masterKey: null, isUnlocked: false, account: "unknown",
    hasPin: false, protect: null, deviceSetup: null });
});

async function newUser() {
  await auth().signUp("a@example.com", "Passw0rd!x");
  const code = newRecoveryCode();
  await auth().createVault("Ann", "my dog eats blue socks", code);
  await auth().setDevicePin("246810");
  auth().finishDeviceSetup();
  await settled();
  return code;
}

it("is quiet at sign-up and on known devices, and warns about a new one before it unlocks", async () => {
  await newUser();
  await auth().signIn("a@example.com", "x");
  await settled();
  expect(emails()).toEqual([]);

  localStorage.clear(); // another browser
  await DeviceKeys.clear();
  await auth().signIn("a@example.com", "x");
  await vi.waitFor(() => expect(emails()).toEqual(["send-email:new_device"]));
  expect(auth().isUnlocked).toBe(false);
  expect(bell()).toEqual(["New sign-in"]);
  await auth().unlockWithPassphrase("my dog eats blue socks");
  await settled();
  expect(emails()).toHaveLength(1);
});

it("keeps the device id of version 1.1.13", async () => {
  await newUser();
  const place = `hushkey_device_id_${auth().user!.id}`;
  localStorage.setItem("hushkey_device_id", localStorage.getItem(place)!);
  localStorage.removeItem(place);
  await auth().signIn("a@example.com", "x");
  await settled();
  expect(emails()).toEqual([]);
});

it("warns at the third and fifth failed try, not at the first", async () => {
  await newUser();
  await auth().lock();
  const fail = async () => {
    const record = JSON.parse(localStorage.getItem("hushkey-rate-limit") ?? "{}");
    for (const key in record) record[key].lastAttempt = 0; // skip the pause
    localStorage.setItem("hushkey-rate-limit", JSON.stringify(record));
    await expect(auth().unlockWithPin("000111")).rejects.toThrow("Wrong PIN");
    await settled();
  };
  await fail(); await fail();
  expect(emails()).toEqual([]);
  await fail();
  expect(emails()).toEqual(["send-email:failed_unlock"]);
  await fail(); await fail();
  expect(emails()).toHaveLength(2);
});

it("warns when the recovery code is used and when the passphrase changes", async () => {
  const code = await newUser();
  await auth().changePassphrase("246810", "another good passphrase");
  await settled();
  expect(emails()).toEqual(["send-email:passphrase_changed"]);
  await auth().lock();
  noWait();
  await auth().unlockWithRecoveryCode(code);
  await settled();
  expect(emails()[1]).toBe("send-email:recovery_used");
  await auth().protectVault("one more good passphrase", newRecoveryCode());
  await settled();
  expect(emails()[2]).toBe("send-email:passphrase_changed");
});

it("follows the settings in the database, and sends no address or text", async () => {
  await sendSecurityAlert("user-1", "new_device"); // no row yet: on by default
  expect(emails()).toHaveLength(1);
  expect(Object.keys(invoke.mock.calls[0][1].body)).toEqual(["kind", "timeZone"]);
  setting({ notify_new_device_login: false });
  await sendSecurityAlert("user-1", "new_device");
  setting({ notify_email_notifications: false });
  await sendSecurityAlert("user-1", "failed_unlock");
  expect(emails()).toHaveLength(1);
  expect(bell()).toHaveLength(3); // the bell always has them
});

it("tells the truth about the test email", async () => {
  expect(await sendTestAlert("user-1")).toBe("sent");
  const refuse = (error: string) => invoke.mockResolvedValue({
    error: { context: new Response(JSON.stringify({ error }), { status: 500 }) },
  });
  refuse("not_configured");
  await expect(sendTestAlert("user-1")).rejects.toThrow("RESEND_API_KEY");
  refuse("sender_not_verified");
  await expect(sendTestAlert("user-1")).rejects.toThrow("own domain");
  setting({ notify_email_notifications: false });
  expect(await sendTestAlert("user-1")).toBe("email_off");
});

it("does not stop an unlock when an alert fails", async () => {
  await newUser();
  invoke.mockRejectedValue(new Error("down"));
  localStorage.clear();
  await auth().signIn("a@example.com", "x");
  await auth().unlockWithPin("246810");
  expect(auth().isUnlocked).toBe(true);
  network.online = false;
  expect(await auth().checkNewDevice()).toBe(false);
});

it("limits how many emails the server sends", async () => {
  const sql = await openDatabase();
  const user = "11111111-1111-4111-8111-111111111111";
  await sql.db.exec(`INSERT INTO auth.users VALUES ('${user}')`);
  const claim = async (kind: string) =>
    (await sql.rows("SELECT claim_security_email($1, $2) AS id", [user, kind]))[0].id;
  const later = (time: string) =>
    sql.rows(`UPDATE security_emails SET sent_at = sent_at - INTERVAL '${time}'`);

  expect(await claim("new_device")).toBeTruthy();
  expect(await claim("new_device")).toBeNull();
  expect(await claim("failed_unlock")).toBeTruthy();
  await later("16 minutes");
  expect(await claim("new_device")).toBeTruthy();
  for (let i = 0; i < 17; i++) {
    await later("2 minutes");
    expect(await claim("test")).toBeTruthy();
  }
  await later("2 minutes");
  expect(await claim("test")).toBeNull(); // 20 today
  await later("1 day");
  expect(await claim("test")).toBeTruthy();

  await expect(sql.as(user, "SELECT claim_security_email($1, 'test')", [user])).rejects.toThrow("permission denied");
  await expect(sql.as(user, "SELECT * FROM security_emails")).rejects.toThrow("permission denied");
});

it("names devices in plain words", () => {
  expect(describeDevice("Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36")).toBe("Samsung Internet on Android");
  expect(describeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 Version/18.4 Mobile/15E148 Safari/604.1")).toBe("Safari on iPhone");
  expect(describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36 Edg/130.0")).toBe("Edge on Windows");
  expect(describeDevice("")).toBe("Unknown device");
});

describe("notifications of the device", () => {
  const show = vi.fn(async () => {});
  /** Chrome on Android has Notification, but only the service worker may use it */
  const android = () => {
    const refuses: any = function () { throw new TypeError("Illegal constructor. Use ServiceWorkerRegistration.showNotification() instead."); };
    refuses.permission = "granted";
    vi.stubGlobal("Notification", refuses);
  };
  const worker = (value: unknown) =>
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value });

  beforeEach(async () => {
    show.mockClear();
    await newUser();
    setting({ notify_push_notifications: true, notify_email_notifications: true });
    server.tables.app_notifications = [];
    invoke.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal("crypto", webcrypto);
    delete (navigator as any).serviceWorker;
  });

  it("go through the service worker on Android, and the email is sent too", async () => {
    android();
    worker({ getRegistration: async () => ({ showNotification: show }) });
    await sendSecurityAlert(auth().user!.id, "new_device");
    await settled();
    expect(emails()).toEqual(["send-email:new_device"]);
    expect(bell()).toEqual(["New sign-in"]);
    expect(show).toHaveBeenCalledWith("New sign-in", expect.objectContaining({ body: expect.stringContaining("new device") }));
  });

  it("never stop the email, also when nothing can show them", async () => {
    android();
    const broken = [undefined, { getRegistration: async () => undefined }, { getRegistration: async () => { throw new Error("no"); } }];
    for (const value of broken) {
      worker(value);
      invoke.mockClear();
      await sendSecurityAlert(auth().user!.id, "recovery_used");
      await settled();
      expect(emails()).toEqual(["send-email:recovery_used"]);
    }
  });

  it("use the normal way on computers, with a picture that exists", async () => {
    const shown: any[] = [];
    const normal: any = function (title: string, options: object) { shown.push([title, options]); };
    normal.permission = "granted";
    vi.stubGlobal("Notification", normal);
    worker({ getRegistration: async () => ({ showNotification: show }) });
    await sendSecurityAlert(auth().user!.id, "new_device");
    await settled();
    expect(shown).toHaveLength(1);
    expect(show).not.toHaveBeenCalled();
    expect(existsSync(`public${shown[0][1].icon}`)).toBe(true);
  });
});
