import { beforeEach, expect, it, vi } from "vitest";
import { openDatabase } from "./database";
import EncryptionService from "../src/services/encryption";
import ShareEncryptionService from "../src/services/shareEncryption";
import { useShareStore, WrongSharePasswordError } from "../src/stores/shareStore";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
let sql: Awaited<ReturnType<typeof openDatabase>>;
/** Every answer the server gives to a visitor */
const answers: string[] = [];

// The app talks to the real scripts of the db folder
vi.mock("../src/supabaseClient", () => ({
  supabase: {
    from: (table: string) => ({
      insert: async (row: Record<string, any>) => {
        const columns = Object.keys(row);
        await sql.as(USER,
          `INSERT INTO ${table} (${columns}) VALUES (${columns.map((_, i) => `$${i + 1}`)})`,
          Object.values(row));
        return { error: null };
      },
      select: () => ({ eq: () => ({ order: async () => ({ data: await sql.rows(`SELECT * FROM ${table}`), error: null }) }) }),
    }),
    rpc: async (name: string, args: Record<string, any>) => {
      const named = Object.keys(args).map((key, i) => `${key} => $${i + 1}`);
      const [row] = await sql.as(null, `SELECT ${name}(${named}) AS data`, Object.values(args));
      answers.push(JSON.stringify(row.data));
      return { data: row.data, error: null };
    },
  },
}));
vi.spyOn(console, "error").mockImplementation(() => {});

const secret = { name: "Bank", type: "LOGIN", data: { password: "s3cret" } };
const store = () => useShareStore.getState();
const share = async (options: Record<string, any> = {}) =>
  store().createShare(USER, "item", secret, EncryptionService.generateKey(), {
    itemId: USER, shareMethod: "url", passwordProtected: !!options.password, ...options,
  });
const visit = async ({ token, key }: { token: string; key: string }, password?: string) =>
  store().openShare(token, key, await store().fetchShareInfo(token, key), password);
const row = async () => (await sql.rows("SELECT * FROM shares"))[0];
const GONE = "not found";

beforeEach(async () => {
  answers.length = 0;
  sql = await openDatabase();
  await sql.db.exec(`
    INSERT INTO auth.users VALUES ('${USER}'), ('${OTHER}');
    INSERT INTO vaults (id, user_id, name_encrypted, icon) VALUES ('${USER}', '${USER}', 'x', 'x');
    INSERT INTO items (id, vault_id, type, data_encrypted) VALUES ('${USER}', '${USER}', 'LOGIN', 'x');
  `);
});

it("opens a normal share again and again, and counts", async () => {
  const link = await share();
  for (let i = 0; i < 3; i++) expect(await visit(link)).toEqual(secret);
  expect((await row()).view_count).toBe(3);
  expect(await sql.rows("SELECT access_granted FROM share_access_logs")).toHaveLength(3);
});

it("opens a one-time share once, also when two visitors come together", async () => {
  const link = await share({ oneTimeAccess: true });
  const info = await store().fetchShareInfo(link.token, link.key);
  expect((await row()).view_count).toBe(0); // looking does not count
  const results = await Promise.allSettled(
    [1, 2, 3].map(() => store().openShare(link.token, link.key, info)));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  await expect(visit(link)).rejects.toThrow(GONE);
  expect(await row()).toMatchObject({ view_count: 1, revoked: true });
});

it("stops after the chosen number of views, after the end date, and when revoked", async () => {
  const two = await share({ maxViews: 2 });
  await visit(two);
  await visit(two);
  await expect(visit(two)).rejects.toThrow(GONE);

  const old = await share({ expiresAt: "2020-01-01T00:00:00Z" });
  await expect(visit(old)).rejects.toThrow(GONE);

  const stopped = await share();
  await sql.rows("UPDATE shares SET revoked = TRUE WHERE share_token = $1", [stopped.token]);
  await expect(visit(stopped)).rejects.toThrow(GONE);
});

it("gives no content before the password is right, and stops after 10 wrong ones", async () => {
  const link = await share({ password: "open sesame", maxViews: 1 });
  const { encrypted_data, password_hash } = await row();
  await expect(visit(link, "wrong")).rejects.toMatchObject({ attemptsLeft: 9 });
  const [, salt, check] = password_hash.split(":");
  // Not even with the value that is stored on the server
  const [stolen] = await sql.as(null, "SELECT open_share($1, $2) AS r", [link.token, check]);
  expect(stolen.r.status).toBe("wrong_password");
  const [none] = await sql.as(null, "SELECT open_share($1) AS r", [link.token]);
  expect(none.r).toEqual({ status: "wrong_password", attempts_left: 7 });
  expect(answers.join()).not.toContain(encrypted_data);
  expect(answers.join()).not.toContain(check);
  expect(answers.join()).toContain(salt);
  expect((await row()).view_count).toBe(0);

  expect(await visit(link, "open sesame")).toEqual(secret);
  await expect(visit(link, "open sesame")).rejects.toThrow(GONE);

  const second = await share({ password: "open sesame" });
  const info = await store().fetchShareInfo(second.token, second.key);
  for (let left = 9; left >= 0; left--) {
    const [r] = await sql.as(null, "SELECT open_share($1, 'nope') AS r", [second.token]);
    expect(r.r.attempts_left).toBe(left);
  }
  await expect(store().openShare(second.token, second.key, info, "open sesame")).rejects.toThrow(GONE);
});

it("does not use up a view when the link is incomplete", async () => {
  const link = await share({ oneTimeAccess: true });
  await expect(visit({ ...link, key: link.key.slice(0, -4) })).rejects.toThrow("corrupted");
  expect(await visit(link)).toEqual(secret);
});

it("keeps password links of version 1.1.13 working, and stops very old ones", async () => {
  sql = await openDatabase({ upTo: "010" });
  await sql.db.exec(`
    INSERT INTO auth.users VALUES ('${USER}');
    INSERT INTO vaults (id, user_id, name_encrypted, icon) VALUES ('${USER}', '${USER}', 'x', 'x');
    INSERT INTO items (id, vault_id, type, data_encrypted) VALUES ('${USER}', '${USER}', 'LOGIN', 'x');`);
  const key = EncryptionService.generateKey();
  const data = await ShareEncryptionService.encryptForShare(secret, key);
  const salt = EncryptionService.generateSalt();
  const hash = `pbkdf2:${salt}:${await ShareEncryptionService.passwordProof("open sesame", salt)}`;
  for (const [token, password] of [["new", hash], ["ancient", "c2hhMjU2"]]) {
    await sql.rows(`INSERT INTO shares (user_id, share_type, item_id, share_method, share_token, encrypted_data,
      password_protected, password_hash) VALUES ($1, 'item', $1, 'url', $2, $3, TRUE, $4)`, [USER, token, data, password]);
  }
  await sql.run("011_share_limits.sql");
  const link = { token: "new", key: ShareEncryptionService.shareKeyToString(key) };
  await expect(visit(link, "nope")).rejects.toBeInstanceOf(WrongSharePasswordError);
  expect(await visit(link, "open sesame")).toEqual(secret);
  // Until 013 runs, the older app can still open shares
  expect(await sql.as(null, "SELECT * FROM get_share_by_token('new')")).toHaveLength(1);

  await sql.run("013_share_limits_cleanup.sql");
  expect(await visit(link, "open sesame")).toEqual(secret);
  await expect(visit({ ...link, token: "ancient" }, "x")).rejects.toThrow(GONE);
  await expect(sql.as(null, "SELECT * FROM get_share_by_token('new')")).rejects.toThrow("does not exist");
});

it("shows visitors and other users nothing directly", async () => {
  await share();
  expect(await sql.as(null, "SELECT * FROM shares")).toEqual([]);
  expect(await sql.as(OTHER, "SELECT * FROM shares")).toEqual([]);
  expect(await sql.as(USER, "SELECT * FROM shares")).toHaveLength(1);
  expect(await sql.as(OTHER, "UPDATE shares SET view_count = 0 RETURNING id")).toEqual([]);
  await expect(sql.as(null, "SELECT share_is_open(s) FROM shares s")).rejects.toThrow("permission denied");
  const { id } = await row();
  await expect(sql.as(OTHER, "INSERT INTO share_access_logs (share_id, access_granted) VALUES ($1, TRUE)", [id]))
    .rejects.toThrow("row-level security");
});

it("can run all scripts twice", async () => {
  for (const name of ["005_db_schema_sharing.sql", "008_security_hardening.sql", "009_vault_key.sql",
    "010_private_logs.sql", "011_share_limits.sql", "013_share_limits_cleanup.sql"]) await sql.run(name);
  const policies = await sql.rows("SELECT policyname FROM pg_policies WHERE tablename = 'shares'");
  expect(policies.map((p) => p.policyname).join()).not.toContain("public");
});
