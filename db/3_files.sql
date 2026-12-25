-- HushKey Vault database, 3: storage of the encrypted files

BEGIN;

INSERT INTO storage.buckets (id, name, public)
VALUES ('hushkey-vault', 'hushkey-vault', FALSE)
ON CONFLICT (id) DO NOTHING;

-- Each user has one folder, named like the user id: user / item / file
DROP POLICY IF EXISTS "Users can upload to own folder" ON storage.objects;
CREATE POLICY "Users can upload to own folder" ON storage.objects
    FOR INSERT TO authenticated WITH CHECK (
        bucket_id = 'hushkey-vault' AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Users can read own files" ON storage.objects;
CREATE POLICY "Users can read own files" ON storage.objects
    FOR SELECT TO authenticated USING (
        bucket_id = 'hushkey-vault' AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Users can update own files" ON storage.objects;
CREATE POLICY "Users can update own files" ON storage.objects
    FOR UPDATE TO authenticated USING (
        bucket_id = 'hushkey-vault' AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Users can delete own files" ON storage.objects;
CREATE POLICY "Users can delete own files" ON storage.objects
    FOR DELETE TO authenticated USING (
        bucket_id = 'hushkey-vault' AND (storage.foldername(name))[1] = auth.uid()::text
    );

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

COMMIT;

NOTIFY pgrst, 'reload schema';
