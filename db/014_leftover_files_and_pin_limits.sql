-- HushKey Vault - Leftover files and PIN limits
-- Run this BEFORE the app version that uses it is deployed. The older app
-- version keeps working. Safe to run more than once.

BEGIN;

-- ============================================================================
-- LEFTOVER FILES
-- ============================================================================

-- Files of the signed-in user that no attachment points to. The app removes
-- them through the storage service. Deleting rows here would keep the files.
CREATE OR REPLACE FUNCTION leftover_files()
RETURNS SETOF TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT o.name
    FROM storage.objects o
    WHERE o.bucket_id = 'hushkey-vault'
      AND starts_with(o.name, auth.uid()::text || '/')
      AND NOT EXISTS (
          SELECT 1 FROM file_attachments f
          WHERE f.file_data_encrypted = o.name
             -- An early version stored the path encrypted, but used this id
             OR f.id::text = split_part(o.name, '/', 3)
      )
      -- The item is gone. If not, this can be an upload that is still running.
      AND (
          NOT EXISTS (SELECT 1 FROM items i WHERE i.id::text = split_part(o.name, '/', 2))
          OR o.created_at < NOW() - INTERVAL '1 hour'
      )
    LIMIT 1000;
$$;

REVOKE ALL ON FUNCTION leftover_files() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION leftover_files() TO authenticated;

-- ============================================================================
-- PIN LIMITS
-- ============================================================================

ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS failed_pin_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS pin_locked_until TIMESTAMPTZ;

-- Users may change their own profile, but not these two columns
CREATE OR REPLACE FUNCTION protect_pin_limits()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF current_user IN ('anon', 'authenticated') THEN
        IF TG_OP = 'INSERT' THEN
            NEW.failed_pin_attempts := 0;
            NEW.pin_locked_until := NULL;
        ELSE
            NEW.failed_pin_attempts := OLD.failed_pin_attempts;
            NEW.pin_locked_until := OLD.pin_locked_until;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_pin_limits ON user_profiles;
CREATE TRIGGER protect_pin_limits
    BEFORE INSERT OR UPDATE ON user_profiles
    FOR EACH ROW EXECUTE FUNCTION protect_pin_limits();

-- Deleting the profile would reset the count, and lose the keys of the vault.
-- Deleting the account still removes it.
DROP POLICY IF EXISTS "user_profiles_delete_policy" ON user_profiles;

-- Ask before each PIN try. It counts as failed until clear_pin_attempts is
-- called. After 5 failed tries in a row, the PIN stops for 15 minutes on all
-- devices of the user.
CREATE OR REPLACE FUNCTION start_pin_attempt()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    c_max_attempts CONSTANT INTEGER := 5;
    v user_profiles;
    v_failed INTEGER;
BEGIN
    SELECT * INTO v FROM user_profiles WHERE user_id = auth.uid() FOR UPDATE;
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;
    IF v.pin_locked_until > NOW() THEN
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'wait_seconds', CEIL(EXTRACT(EPOCH FROM v.pin_locked_until - NOW()))
        );
    END IF;

    -- A lock that is over starts a new count
    v_failed := CASE WHEN v.pin_locked_until IS NULL THEN v.failed_pin_attempts ELSE 0 END + 1;
    UPDATE user_profiles
    SET failed_pin_attempts = v_failed,
        pin_locked_until = CASE WHEN v_failed >= c_max_attempts THEN NOW() + INTERVAL '15 minutes' END
    WHERE user_id = v.user_id;
    RETURN jsonb_build_object('allowed', TRUE, 'attempts_left', c_max_attempts - v_failed);
END;
$$;

-- The vault was opened
CREATE OR REPLACE FUNCTION clear_pin_attempts()
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    UPDATE user_profiles
    SET failed_pin_attempts = 0, pin_locked_until = NULL
    WHERE user_id = auth.uid() AND failed_pin_attempts > 0;
$$;

REVOKE ALL ON FUNCTION protect_pin_limits() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION start_pin_attempt() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION clear_pin_attempts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION start_pin_attempt() TO authenticated;
GRANT EXECUTE ON FUNCTION clear_pin_attempts() TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
