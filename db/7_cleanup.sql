-- HushKey Vault database, 7: remove what older versions left behind
-- A new database has nothing to remove. In an existing one, run this when all
-- devices have version 1.1.14 or newer.

BEGIN;

-- Opened shares without counting the view or checking the password
DROP FUNCTION IF EXISTS get_share_by_token(TEXT);
DROP FUNCTION IF EXISTS record_share_access(TEXT);

-- Very old password shares used a weak format. They stop working.
UPDATE shares
SET revoked = TRUE, revoked_at = NOW()
WHERE password_protected
  AND NOT COALESCE(revoked, FALSE)
  AND COALESCE(password_hash, '') NOT LIKE 'pbkdf2:%'
  AND COALESCE(password_hash, '') NOT LIKE 'v2:%';

-- Names of items and vaults do not belong in the log. New entries hold an id.
UPDATE activity_logs
SET details = regexp_replace(details, '^(Created \w+ item|Updated item): .*$', '\1')
WHERE details ~ '^(Created \w+ item|Updated item): '
  AND details !~ ': [0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';

UPDATE activity_logs
SET details = 'Restored vault' || coalesce(substring(details from ' with [0-9]+ items$'), '')
WHERE details ~ '^Restored vault '
  AND details !~ '^Restored vault( with [0-9]+ items|: [0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}( with [0-9]+ items)?)$';

-- Results of old scans held a hash of each reused password. Nothing uses it.
UPDATE guardian_findings SET details = details - 'group_hash'
WHERE details ->> 'group_hash' IS NOT NULL;

-- Never used by the app
DROP VIEW IF EXISTS active_vaults, active_items, user_activity_summary;
DROP FUNCTION IF EXISTS cleanup_expired_sessions();
DROP FUNCTION IF EXISTS leftover_files();
DROP FUNCTION IF EXISTS get_vault_item_count(UUID);

-- The primary key or a unique rule has the same index already
DROP INDEX IF EXISTS idx_user_profiles_user_id, idx_user_settings_user_id, idx_shares_token;

-- Tables the app no longer uses. One that still has data stays.
DO $$
DECLARE
    v_table TEXT;
    v_has_data BOOLEAN;
BEGIN
    FOREACH v_table IN ARRAY ARRAY['notifications', 'biometric_credentials'] LOOP
        IF to_regclass('public.' || v_table) IS NULL THEN
            CONTINUE;
        END IF;
        EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I)', v_table) INTO v_has_data;
        IF v_has_data THEN
            RAISE NOTICE 'Kept the unused table %, because it has data', v_table;
        ELSE
            EXECUTE format('DROP TABLE public.%I', v_table);
        END IF;
    END LOOP;
END;
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';
