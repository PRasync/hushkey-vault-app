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

COMMIT;
