-- HushKey Vault database, 1: profiles, settings and devices

BEGIN;

-- Keeps updated_at right on every change
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- ============================================================================
-- PROFILES
-- ============================================================================

-- One random vault key encrypts all data. The server has two locked copies of
-- it: one opens with the passphrase, one with the recovery code. The PIN stays
-- on the device. See docs/vault-key.md
CREATE TABLE IF NOT EXISTS user_profiles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,

    passphrase_key JSONB,
    recovery_key JSONB,

    -- Accounts made before 1.1.11, until the user sets a passphrase
    salt TEXT,
    pin_verification TEXT,

    name_encrypted TEXT,
    recovery_email_encrypted TEXT,
    avatar VARCHAR(10),

    -- Not used
    public_key TEXT,
    private_key_encrypted TEXT,

    -- Wrong PINs in a row. Only the functions below change these.
    failed_pin_attempts INTEGER NOT NULL DEFAULT 0,
    pin_locked_until TIMESTAMPTZ,

    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Older databases
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS passphrase_key JSONB;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS recovery_key JSONB;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS failed_pin_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS pin_locked_until TIMESTAMPTZ;
ALTER TABLE user_profiles ALTER COLUMN salt DROP NOT NULL;

-- Never let an account lose its last way in
ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS user_profiles_has_key;
ALTER TABLE user_profiles ADD CONSTRAINT user_profiles_has_key CHECK (
    salt IS NOT NULL
    OR (passphrase_key IS NOT NULL AND recovery_key IS NOT NULL)
);

DROP TRIGGER IF EXISTS update_user_profiles_updated_at ON user_profiles;
CREATE TRIGGER update_user_profiles_updated_at
    BEFORE UPDATE ON user_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- PIN LIMITS
-- ============================================================================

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

-- ============================================================================
-- SETTINGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

    -- Security settings
    auto_lock_minutes INTEGER DEFAULT 5,
    clipboard_clear_seconds INTEGER DEFAULT 30,
    unlock_method VARCHAR(20) DEFAULT 'pin',
    allow_screenshots BOOLEAN DEFAULT FALSE,
    biometric_enabled BOOLEAN DEFAULT FALSE,

    -- UI settings
    theme VARCHAR(20) DEFAULT 'dark',
    accent_color VARCHAR(20) DEFAULT 'violet',
    group_items_by_category BOOLEAN DEFAULT FALSE,

    -- Notification preferences
    notify_new_device_login BOOLEAN DEFAULT TRUE,
    notify_failed_login_attempts BOOLEAN DEFAULT TRUE,
    notify_weak_password_alerts BOOLEAN DEFAULT TRUE,
    notify_expiry_reminders BOOLEAN DEFAULT TRUE,
    notify_backup_health BOOLEAN DEFAULT TRUE,
    notify_monthly_report BOOLEAN DEFAULT TRUE,
    notify_session_alerts BOOLEAN DEFAULT FALSE,
    notify_shared_vault_updates BOOLEAN DEFAULT TRUE,
    notify_push_notifications BOOLEAN DEFAULT FALSE,
    notify_email_notifications BOOLEAN DEFAULT TRUE,

    -- Sync & Trash
    last_sync TIMESTAMPTZ DEFAULT NOW(),
    auto_delete_days INTEGER DEFAULT 30,

    -- Backup settings
    last_backup_at TIMESTAMPTZ,
    backup_reminder_enabled BOOLEAN DEFAULT TRUE,
    backup_frequency_days INTEGER DEFAULT 30,

    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(user_id)
);

DROP TRIGGER IF EXISTS update_user_settings_updated_at ON user_settings;
CREATE TRIGGER update_user_settings_updated_at
    BEFORE UPDATE ON user_settings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- DEVICES
-- ============================================================================

CREATE TABLE IF NOT EXISTS devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    device_id TEXT NOT NULL UNIQUE,
    device_name TEXT,
    fingerprint TEXT,
    is_trusted BOOLEAN DEFAULT FALSE,

    location VARCHAR(255),
    ip_address INET,
    user_agent TEXT,

    last_active TIMESTAMPTZ DEFAULT NOW(),
    last_seen TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ
);

-- Older databases
ALTER TABLE devices ADD COLUMN IF NOT EXISTS fingerprint TEXT;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS is_trusted BOOLEAN DEFAULT FALSE;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS last_active TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_devices_user_id ON devices(user_id);
CREATE INDEX IF NOT EXISTS idx_devices_last_seen ON devices(last_seen DESC);
CREATE INDEX IF NOT EXISTS idx_devices_expires_at ON devices(expires_at);
CREATE INDEX IF NOT EXISTS idx_devices_fingerprint ON devices(user_id, fingerprint);

-- ============================================================================
-- ACCESS RULES (start clean, so that no rule of an older version stays)
-- ============================================================================

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE p RECORD;
BEGIN
    FOR p IN SELECT tablename, policyname FROM pg_policies
             WHERE schemaname = 'public' AND tablename IN ('user_profiles', 'user_settings', 'devices')
    LOOP
        EXECUTE format('DROP POLICY %I ON %I', p.policyname, p.tablename);
    END LOOP;
END;
$$;

-- No DELETE: it would lose the keys of the vault, and reset the PIN count.
-- Deleting the account removes the profile.
CREATE POLICY "Users read own profile" ON user_profiles
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users create own profile" ON user_profiles
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users change own profile" ON user_profiles
    FOR UPDATE TO authenticated USING (auth.uid() = user_id);
GRANT SELECT, INSERT, UPDATE ON user_profiles TO authenticated;

CREATE POLICY "Users manage own settings" ON user_settings
    FOR ALL TO authenticated USING (auth.uid() = user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON user_settings TO authenticated;

CREATE POLICY "Users manage own devices" ON devices
    FOR ALL TO authenticated USING (auth.uid() = user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON devices TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
