-- HushKey Vault - Share limits on the server
-- Run this BEFORE the app version that uses it is deployed. It only adds
-- things, so the older app version keeps working.
-- After the new version is live, run 013_share_limits_cleanup.sql.

BEGIN;

ALTER TABLE shares ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0;

-- A share that can still be opened
CREATE OR REPLACE FUNCTION share_is_open(s shares)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT NOT COALESCE(s.revoked, FALSE)
       AND (s.expires_at IS NULL OR s.expires_at > NOW())
       AND (s.max_views IS NULL OR COALESCE(s.view_count, 0) < s.max_views)
       AND NOT (COALESCE(s.one_time_access, FALSE) AND COALESCE(s.view_count, 0) > 0);
$$;

-- What the page needs before it opens a share. No content and no password
-- check value, only the salt. Does not count as a view.
CREATE OR REPLACE FUNCTION get_share_info(p_token TEXT)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'share_type', s.share_type,
        'password_protected', COALESCE(s.password_protected, FALSE),
        'password_salt', split_part(COALESCE(s.password_hash, ''), ':', 2),
        'one_time_access', COALESCE(s.one_time_access, FALSE),
        'expires_at', s.expires_at,
        'max_views', s.max_views,
        'view_count', COALESCE(s.view_count, 0),
        'key_check', s.encryption_key_hint
    )
    FROM shares s
    WHERE s.share_token = p_token AND share_is_open(s);
$$;

-- Open a share: check it, count the view and return the content in one step.
-- The row is locked, so two visitors cannot both use the last view.
-- p_proof is made from the password in the browser. The password itself never
-- reaches the server.
CREATE OR REPLACE FUNCTION open_share(p_token TEXT, p_proof TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    c_max_attempts CONSTANT INTEGER := 10;
    v shares;
    v_valid BOOLEAN;
BEGIN
    SELECT * INTO v FROM shares WHERE share_token = p_token FOR UPDATE;
    IF NOT FOUND OR NOT share_is_open(v) THEN
        RETURN jsonb_build_object('status', 'unavailable');
    END IF;

    IF COALESCE(v.password_protected, FALSE) THEN
        v_valid := COALESCE(CASE split_part(v.password_hash, ':', 1)
            WHEN 'v2' THEN split_part(v.password_hash, ':', 3)
                 = encode(sha256(convert_to(p_proof, 'UTF8')), 'hex')
            -- Shares made before this version
            WHEN 'pbkdf2' THEN split_part(v.password_hash, ':', 3) = p_proof
        END, FALSE);

        IF NOT v_valid THEN
            UPDATE shares
            SET failed_attempts = failed_attempts + 1,
                revoked = COALESCE(revoked, FALSE) OR failed_attempts + 1 >= c_max_attempts,
                revoked_at = CASE WHEN failed_attempts + 1 >= c_max_attempts THEN NOW() ELSE revoked_at END
            WHERE id = v.id;
            INSERT INTO share_access_logs (share_id, access_granted, failure_reason)
            VALUES (v.id, FALSE, 'wrong password');
            RETURN jsonb_build_object(
                'status', 'wrong_password',
                'attempts_left', GREATEST(0, c_max_attempts - v.failed_attempts - 1)
            );
        END IF;
    END IF;

    UPDATE shares
    SET view_count = COALESCE(view_count, 0) + 1,
        failed_attempts = 0,
        last_accessed_at = NOW(),
        revoked = COALESCE(one_time_access, FALSE),
        revoked_at = CASE WHEN one_time_access THEN NOW() ELSE revoked_at END
    WHERE id = v.id;
    INSERT INTO share_access_logs (share_id, access_granted) VALUES (v.id, TRUE);

    RETURN jsonb_build_object('status', 'ok', 'encrypted_data', v.encrypted_data);
END;
$$;

REVOKE ALL ON FUNCTION share_is_open(shares) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION get_share_info(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION open_share(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_share_info(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION open_share(TEXT, TEXT) TO anon, authenticated;

-- Only the function above writes this log
DROP POLICY IF EXISTS "System can insert access logs" ON share_access_logs;

COMMIT;

NOTIFY pgrst, 'reload schema';
