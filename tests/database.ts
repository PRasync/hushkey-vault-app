/** A real Postgres in memory, with the files of the db folder applied */
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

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
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  CREATE FUNCTION storage.foldername(name TEXT) RETURNS TEXT[] LANGUAGE sql IMMUTABLE AS
    $$ SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated, service_role;
  GRANT ALL ON storage.objects TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
`;

/** Projects from before 2026 give everybody all rights on new tables. Only the access rules protect them. */
const OLD_PROJECT = `
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
`;

const FILES = readdirSync("db").filter((name) => name.endsWith(".sql")).sort();

export async function openDatabase({ oldProject = false } = {}) {
  const db = new PGlite();
  await db.exec(SUPABASE + (oldProject ? OLD_PROJECT : ""));
  /** Run one file, or all of them in order */
  const run = async (...names: string[]) => {
    for (const name of names.length ? names : FILES) {
      await db.exec(readFileSync(`db/${name}`, "utf8"));
    }
  };
  await run();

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
