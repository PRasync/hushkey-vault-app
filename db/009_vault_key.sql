-- HushKey Vault - Vault key
-- Run this BEFORE the app version that uses it is deployed.
-- It only adds columns, so the older app version keeps working.
--
-- One random vault key encrypts all data. The server stores two locked copies
-- of it: one opens with the passphrase, one with the recovery code. The PIN
-- stays on the device. Older accounts still use salt + pin_verification until
-- the user sets a passphrase; the app then clears both.

BEGIN;

ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS passphrase_key JSONB;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS recovery_key JSONB;
ALTER TABLE user_profiles ALTER COLUMN salt DROP NOT NULL;

-- Never let an account lose its last way in
ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS user_profiles_has_key;
ALTER TABLE user_profiles ADD CONSTRAINT user_profiles_has_key CHECK (
    salt IS NOT NULL
    OR (passphrase_key IS NOT NULL AND recovery_key IS NOT NULL)
);

COMMIT;

-- Make the new columns visible to the API right away
NOTIFY pgrst, 'reload schema';
