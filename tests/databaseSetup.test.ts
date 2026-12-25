import { expect, it } from "vitest";
import { openDatabase } from "./database";

const ANN = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

/** One row of Ann in every table that users can reach, and what they may do */
const ROWS: Record<string, [sql: string, rights: string]> = {
  user_profiles: [`(user_id, salt) VALUES ('${ANN}', 'x')`, "select insert update"],
  user_settings: [`(user_id) VALUES ('${ANN}')`, "select insert update delete"],
  devices: [`(user_id, device_id) VALUES ('${ANN}', 'd')`, "select insert update delete"],
  categories: [`(id, user_id, name_encrypted, color) VALUES ('${ANN}', '${ANN}', 'x', 'x')`, "select insert update delete"],
  vaults: [`(id, user_id, name_encrypted, icon) VALUES ('${ANN}', '${ANN}', 'x', 'x')`, "select insert update delete"],
  items: [`(id, vault_id, type, data_encrypted) VALUES ('${ANN}', '${ANN}', 'LOGIN', 'x')`, "select insert update delete"],
  file_attachments: [`(item_id, name_encrypted, size_bytes, mime_type, file_data_encrypted) VALUES ('${ANN}', 'x', 1, 'x', 'x')`, "select insert delete"],
  shares: [`(id, user_id, share_type, item_id, share_method, share_token, encrypted_data) VALUES ('${ANN}', '${ANN}', 'item', '${ANN}', 'url', 't', 'x')`, "select insert update delete"],
  activity_logs: [`(user_id, action, details) VALUES ('${ANN}', 'x', 'x')`, "select insert delete"],
  app_notifications: [`(user_id, type, title, message) VALUES ('${ANN}', 'x', 'x', 'x')`, "select insert update delete"],
  backup_history: [`(user_id, backup_type) VALUES ('${ANN}', 'zip')`, "select insert"],
  guardian_scans: [`(id, user_id, scan_type, total_items_scanned) VALUES ('${ANN}', '${ANN}', 'x', 1)`, "select insert update delete"],
  guardian_findings: [`(scan_id, user_id, item_id, finding_type, severity) VALUES ('${ANN}', '${ANN}', '${ANN}', 'x', 'x')`, "select insert update delete"],
};
const SERVER_ONLY = ["security_emails", "share_access_logs"];

it.each([["a new Supabase project", false], ["an older one", true]])(
  "lets users reach their own rows and no others, in %s", async (_name, oldProject) => {
    const sql = await openDatabase({ oldProject });
    await sql.db.exec(`INSERT INTO auth.users VALUES ('${ANN}'), ('${BOB}')`);
    const tables = await sql.rows(
      "SELECT relname AS name, relrowsecurity AS rules FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'");
    expect(tables.map((t) => t.name).sort()).toEqual([...Object.keys(ROWS), ...SERVER_ONLY].sort());
    expect(tables.every((t) => t.rules)).toBe(true);

    /** How many rows, or "refused" */
    const reach = (user: string | null, query: string) =>
      sql.as(user, query).then((rows) => rows.length, () => "refused");
    const nothing = [0, "refused"];

    for (const [table, [values]] of Object.entries(ROWS)) {
      expect(nothing, table).toContain(await reach(null, `INSERT INTO ${table} ${values}`));
      expect(await reach(BOB, `INSERT INTO ${table} ${values}`), table).toBe("refused");
      expect(await reach(ANN, `INSERT INTO ${table} ${values} RETURNING 1`), table).toBe(1);
    }
    const column = (table: string) =>
      table === "items" ? "vault_id" : table === "file_attachments" ? "item_id" : "user_id";
    for (const [table, [, rights]] of Object.entries(ROWS).reverse()) {
      const queries = {
        select: `SELECT 1 FROM ${table}`,
        update: `UPDATE ${table} SET ${column(table)} = ${column(table)} RETURNING 1`,
        delete: `DELETE FROM ${table} RETURNING 1`,
      };
      for (const [right, query] of Object.entries(queries)) {
        expect(nothing, `visitor ${right} ${table}`).toContain(await reach(null, query));
        expect(nothing, `other user ${right} ${table}`).toContain(await reach(BOB, query));
        const own = await reach(ANN, query);
        if (rights.includes(right)) expect(own, `own ${right} ${table}`).toBe(1);
        else expect(nothing, `own ${right} ${table}`).toContain(own);
      }
    }
    // Rows cannot be given to somebody else
    await expect(sql.as(ANN, `UPDATE user_profiles SET user_id = '${BOB}'`)).rejects.toThrow("row-level security");
  });

it("gives each user one folder for files", async () => {
  const sql = await openDatabase();
  const add = (user: string | null, path: string) =>
    sql.as(user, "INSERT INTO storage.objects (bucket_id, name) VALUES ('hushkey-vault', $1)", [path]);
  await add(ANN, `${ANN}/item/file`);
  for (const user of [BOB, null]) {
    await expect(add(user, `${ANN}/item/other`)).rejects.toThrow("row-level security");
    expect(await sql.as(user, "SELECT name FROM storage.objects")).toEqual([]);
    expect(await sql.as(user, "DELETE FROM storage.objects RETURNING id")).toEqual([]);
  }
  expect(await sql.as(ANN, "DELETE FROM storage.objects RETURNING id")).toHaveLength(1);
});

it("can run again on a database with data, and changes nothing", async () => {
  const sql = await openDatabase({ oldProject: true });
  await sql.db.exec(`INSERT INTO auth.users VALUES ('${ANN}')`);
  for (const [table, [values]] of Object.entries(ROWS)) await sql.rows(`INSERT INTO ${table} ${values}`);
  const all = async () => JSON.stringify(await Promise.all([
    ...Object.keys(ROWS).map((table) => sql.rows(`SELECT * FROM ${table}`)),
    sql.rows("SELECT * FROM pg_policies ORDER BY schemaname, tablename, policyname"),
  ]));
  const before = await all();
  await sql.run();
  expect(await all()).toBe(before);
});

it("removes unused tables of older versions only when they are empty", async () => {
  const sql = await openDatabase();
  await sql.db.exec("CREATE TABLE notifications (id INT); CREATE TABLE biometric_credentials (id INT); INSERT INTO biometric_credentials VALUES (1)");
  await sql.run("7_cleanup.sql");
  expect(await sql.rows("SELECT to_regclass('notifications') AS a, to_regclass('biometric_credentials')::text AS b"))
    .toEqual([{ a: null, b: "biometric_credentials" }]);
});
