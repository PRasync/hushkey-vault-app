# Database

Seven files, one for each topic. Run them in order. The same files set up a new database and update an existing one.

| File | What is in it |
| --- | --- |
| `1_accounts.sql` | Profiles with the locked vault keys, PIN limits, settings, devices |
| `2_vaults.sql` | Vaults, categories, items, attachments |
| `3_files.sql` | Storage for encrypted files, search for leftover files |
| `4_sharing.sql` | Share links and the functions that open them |
| `5_activity.sql` | Activity log, notifications, backup history, security scans |
| `6_emails.sql` | Limits for security emails |
| `7_cleanup.sql` | Removes what older versions left behind |

## Set up or update

**In the Supabase dashboard:** open the SQL Editor. Paste one file, run it, and go on with the next.

**Or in a terminal**, with the connection string of your project:

```bash
cat db/[1-7]_*.sql | psql "$DATABASE_URL" -v ON_ERROR_STOP=1
```

Every file can run again at any time. It keeps your data. If a file fails, nothing of that file is applied.

In an existing database, run `7_cleanup.sql` only when all your devices have version 1.1.14 or newer.

## Server functions

Deploy both folders of `supabase/functions` in the dashboard under Edge Functions:

- `delete-user-account` deletes an account with all its data and files.
- `send-email` sends security alerts. It needs the secrets `RESEND_API_KEY`, `EMAIL_FROM` and `APP_URL`. Turn "Verify JWT" off for this one: it checks the login itself.

## Change something

- Edit the file of the topic. Do not add a new file with a change.
- Keep every file safe to run again: `IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP ... IF EXISTS`.
- For a new column, change `CREATE TABLE` and also add `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` below it, for databases that exist already.
- A new table needs three things: `ENABLE ROW LEVEL SECURITY`, a rule for who sees which rows, and a `GRANT`. New Supabase projects refuse access without the `GRANT`.
- Add the table to `tests/databaseSetup.test.ts`. The tests run these files in a real Postgres engine, and check that users reach only their own rows.
