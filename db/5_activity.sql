-- HushKey Vault database, 5: activity log, notifications, backups and
-- security scans

BEGIN;

CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    action VARCHAR(50) NOT NULL,
    details TEXT NOT NULL,

    -- Context
    ip_address INET,
    user_agent TEXT,

    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON activity_logs(action);

-- The bell in the app
CREATE TABLE IF NOT EXISTS app_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_app_notifications_user_id ON app_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_app_notifications_created_at ON app_notifications(created_at);

-- When a backup was made. The backups themselves never reach the server.
CREATE TABLE IF NOT EXISTS backup_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    backup_type VARCHAR(20) NOT NULL CHECK (backup_type IN ('csv', 'zip', 'hkb', 'raw_csv', 'raw_zip')),
    created_at TIMESTAMP DEFAULT NOW(),
    item_count INTEGER,
    file_size_bytes BIGINT,
    status VARCHAR(20) DEFAULT 'completed' CHECK (status IN ('completed', 'failed'))
);

-- Older databases
ALTER TABLE backup_history ALTER COLUMN id SET DEFAULT gen_random_uuid();

CREATE INDEX IF NOT EXISTS idx_backup_history_user ON backup_history(user_id);
CREATE INDEX IF NOT EXISTS idx_backup_history_created ON backup_history(created_at DESC);

-- Results of the password check. They hold ids, never a password.
CREATE TABLE IF NOT EXISTS guardian_scans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    scan_type VARCHAR(50) NOT NULL,
    scan_date TIMESTAMPTZ DEFAULT NOW(),
    total_items_scanned INTEGER NOT NULL,
    weak_passwords_count INTEGER DEFAULT 0,
    reused_passwords_count INTEGER DEFAULT 0,
    compromised_passwords_count INTEGER DEFAULT 0,
    scan_duration_ms INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_guardian_scans_user ON guardian_scans(user_id, scan_date DESC);

CREATE TABLE IF NOT EXISTS guardian_findings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_id UUID NOT NULL REFERENCES guardian_scans(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    finding_type VARCHAR(50) NOT NULL,
    severity VARCHAR(20) NOT NULL,
    details JSONB,
    resolved BOOLEAN DEFAULT FALSE,
    resolved_at TIMESTAMPTZ,
    obsolete BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_guardian_findings_scan ON guardian_findings(scan_id);
CREATE INDEX IF NOT EXISTS idx_guardian_findings_obsolete ON guardian_findings(obsolete);
CREATE INDEX IF NOT EXISTS idx_guardian_findings_user ON guardian_findings(user_id, resolved);
CREATE INDEX IF NOT EXISTS idx_guardian_findings_item ON guardian_findings(item_id);

-- ============================================================================
-- ACCESS RULES (start clean, so that no rule of an older version stays)
-- ============================================================================

ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE guardian_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE guardian_findings ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE p RECORD;
BEGIN
    FOR p IN SELECT tablename, policyname FROM pg_policies
             WHERE schemaname = 'public' AND tablename IN ('activity_logs', 'app_notifications', 'backup_history', 'guardian_scans', 'guardian_findings')
    LOOP
        EXECUTE format('DROP POLICY %I ON %I', p.policyname, p.tablename);
    END LOOP;
END;
$$;

-- No UPDATE: entries of a log do not change
CREATE POLICY "Users read own logs" ON activity_logs
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users create own logs" ON activity_logs
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own logs" ON activity_logs
    FOR DELETE TO authenticated USING (auth.uid() = user_id);
GRANT SELECT, INSERT, DELETE ON activity_logs TO authenticated;

CREATE POLICY "Users read own backup history" ON backup_history
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users create own backup history" ON backup_history
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
GRANT SELECT, INSERT ON backup_history TO authenticated;

CREATE POLICY "Users manage own notifications" ON app_notifications
    FOR ALL TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users manage own scans" ON guardian_scans
    FOR ALL TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users manage own findings" ON guardian_findings
    FOR ALL TO authenticated USING (auth.uid() = user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON app_notifications, guardian_scans, guardian_findings TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
