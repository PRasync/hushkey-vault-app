/** A real Postgres in memory, with the scripts of the db folder applied */
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";

/** What Supabase brings along */
const SUPABASE = `
  CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT);
  CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS
    $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', TRUE), '')::uuid $$;
  CREATE SCHEMA storage;
  CREATE TABLE storage.buckets (id TEXT PRIMARY KEY, name TEXT, public BOOLEAN);
  CREATE TABLE storage.objects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id TEXT, name TEXT, created_at TIMESTAMPTZ DEFAULT NOW());
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
`;

const script = (path: string) =>
  readFileSync(path, "utf8").replace(/^NOTIFY .*$/gm, "");

export async function openDatabase({ upTo = "999" } = {}) {
  const db = new PGlite({ extensions: { uuid_ossp } });
  await db.exec(SUPABASE);
  const scripts = readdirSync("db").filter((name) => /^\d{3}_/.test(name)).sort();
  const run = async (name: string) => {
    await db.exec(script(`db/${name}`));
    // The tables of the older migrations folder come after 004
    if (name.startsWith("004")) {
      for (const file of readdirSync("migrations").sort()) {
        await db.exec(script(`migrations/${file}`));
      }
    }
  };
  for (const name of scripts) if (name.slice(0, 3) <= upTo) await run(name);

  return {
    db,
    run,
    rows: async (sql: string, params: any[] = []) =>
      (await db.query<Record<string, any>>(sql, params)).rows,
    /** Run a query with the rights of a visitor or of a signed-in user */
    as: async (userId: string | null, sql: string, params: any[] = []) =>
      db.transaction(async (tx) => {
        await tx.exec(`SET LOCAL ROLE ${userId ? "authenticated" : "anon"}`);
        await tx.query("SELECT set_config('request.jwt.claim.sub', $1, TRUE)", [userId ?? ""]);
        return (await tx.query<Record<string, any>>(sql, params)).rows;
      }),
  };
}
