-- HushKey Vault - Share limits: remove the old way in
-- Run this AFTER the app version that uses open_share is live.

BEGIN;

-- These gave the content away before the view was counted and the password
-- was checked.
DROP FUNCTION IF EXISTS get_share_by_token(TEXT);
DROP FUNCTION IF EXISTS record_share_access(TEXT);

-- Very old password shares used a weak format. They stop working.
UPDATE shares
SET revoked = TRUE, revoked_at = NOW()
WHERE password_protected
  AND NOT COALESCE(revoked, FALSE)
  AND COALESCE(password_hash, '') NOT LIKE 'pbkdf2:%'
  AND COALESCE(password_hash, '') NOT LIKE 'v2:%';

COMMIT;

NOTIFY pgrst, 'reload schema';
