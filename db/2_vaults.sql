-- HushKey Vault database, 2: vaults, categories, items and attachments

BEGIN;

CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name_encrypted TEXT NOT NULL,
    color VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_categories_user_id ON categories(user_id);

CREATE TABLE IF NOT EXISTS vaults (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

    -- Encrypted data
    name_encrypted TEXT NOT NULL,
    description_encrypted TEXT,
    notes_encrypted TEXT,

    -- Metadata
    icon VARCHAR(50) NOT NULL,
    is_shared BOOLEAN DEFAULT FALSE,
    shared_with TEXT[],
    is_deleted BOOLEAN DEFAULT FALSE,

    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_vaults_user_id ON vaults(user_id);
CREATE INDEX IF NOT EXISTS idx_vaults_deleted_at ON vaults(deleted_at);
CREATE INDEX IF NOT EXISTS idx_vaults_is_shared ON vaults(is_shared);
CREATE INDEX IF NOT EXISTS idx_vaults_created_at ON vaults(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vaults_is_deleted ON vaults(is_deleted, deleted_at);

CREATE TABLE IF NOT EXISTS items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,

    -- Item type (LOGIN, CARD, NOTE, etc.)
    type VARCHAR(20) NOT NULL,

    -- All sensitive data encrypted as JSON
    data_encrypted TEXT NOT NULL,

    -- Metadata (not sensitive)
    is_favorite BOOLEAN DEFAULT FALSE,
    is_deleted BOOLEAN DEFAULT FALSE,
    last_accessed_at TIMESTAMPTZ DEFAULT NOW(),
    folder VARCHAR(255),

    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_items_vault_id ON items(vault_id);
CREATE INDEX IF NOT EXISTS idx_items_category_id ON items(category_id);
CREATE INDEX IF NOT EXISTS idx_items_type ON items(type);
CREATE INDEX IF NOT EXISTS idx_items_deleted_at ON items(deleted_at);
CREATE INDEX IF NOT EXISTS idx_items_is_favorite ON items(is_favorite);
CREATE INDEX IF NOT EXISTS idx_items_created_at ON items(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_is_favorite_accessed ON items(is_favorite, last_accessed_at DESC)
    WHERE is_favorite = TRUE AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_items_is_deleted ON items(is_deleted, deleted_at);

CREATE TABLE IF NOT EXISTS file_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,

    -- File metadata (encrypted)
    name_encrypted TEXT NOT NULL,
    size_bytes BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,

    -- Path in the storage bucket, see 3_files.sql
    file_data_encrypted TEXT NOT NULL,

    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_file_attachments_item_id ON file_attachments(item_id);
CREATE INDEX IF NOT EXISTS idx_file_attachments_mime_type ON file_attachments(mime_type);

DROP TRIGGER IF EXISTS update_vaults_updated_at ON vaults;
CREATE TRIGGER update_vaults_updated_at
    BEFORE UPDATE ON vaults
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_items_updated_at ON items;
CREATE TRIGGER update_items_updated_at
    BEFORE UPDATE ON items
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- ACCESS RULES (start clean, so that no rule of an older version stays)
-- ============================================================================

ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE vaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE items ENABLE ROW LEVEL SECURITY;
ALTER TABLE file_attachments ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE p RECORD;
BEGIN
    FOR p IN SELECT tablename, policyname FROM pg_policies
             WHERE schemaname = 'public' AND tablename IN ('categories', 'vaults', 'items', 'file_attachments')
    LOOP
        EXECUTE format('DROP POLICY %I ON %I', p.policyname, p.tablename);
    END LOOP;
END;
$$;

CREATE POLICY "Users manage own categories" ON categories
    FOR ALL TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users manage own vaults" ON vaults
    FOR ALL TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users manage items in own vaults" ON items
    FOR ALL TO authenticated USING (
        EXISTS (SELECT 1 FROM vaults WHERE vaults.id = items.vault_id AND vaults.user_id = auth.uid())
    );
GRANT SELECT, INSERT, UPDATE, DELETE ON categories, vaults, items TO authenticated;

-- No UPDATE: an attachment never changes
CREATE POLICY "Users manage attachments of own items" ON file_attachments
    FOR ALL TO authenticated USING (
        EXISTS (
            SELECT 1 FROM items
            JOIN vaults ON vaults.id = items.vault_id
            WHERE items.id = file_attachments.item_id AND vaults.user_id = auth.uid()
        )
    );
GRANT SELECT, INSERT, DELETE ON file_attachments TO authenticated;
REVOKE UPDATE ON file_attachments FROM authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
