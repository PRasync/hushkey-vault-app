-- HushKey Vault - Private logs
-- Run this AFTER the app version that uses it is deployed. Older versions
-- keep writing this data until they are updated. Safe to run more than once.

BEGIN;

-- 1. Names of items and vaults do not belong in the log. New entries hold an id.
UPDATE activity_logs
SET details = regexp_replace(details, '^(Created \w+ item|Updated item): .*$', '\1')
WHERE details ~ '^(Created \w+ item|Updated item): '
  AND details !~ ': [0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';

UPDATE activity_logs
SET details = 'Restored vault' || coalesce(substring(details from ' with [0-9]+ items$'), '')
WHERE details ~ '^Restored vault '
  AND details !~ '^Restored vault( with [0-9]+ items|: [0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}( with [0-9]+ items)?)$';

-- 2. Results of old scans held a hash of each reused password. Nothing uses it.
UPDATE guardian_findings SET details = details - 'group_hash'
WHERE details ->> 'group_hash' IS NOT NULL;

-- 3. "Clear All Data" could not remove the log: there was no rule for it.
DROP POLICY IF EXISTS "Users delete own logs" ON activity_logs;
CREATE POLICY "Users delete own logs" ON activity_logs
    FOR DELETE USING (auth.uid() = user_id);

COMMIT;
