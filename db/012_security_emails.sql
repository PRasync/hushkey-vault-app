-- HushKey Vault - Security alert emails
-- Run this BEFORE you deploy the send-email function that uses it.
-- It keeps count of the emails, so that nobody gets flooded.

BEGIN;

CREATE TABLE IF NOT EXISTS security_emails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    kind VARCHAR(30) NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_security_emails_user ON security_emails(user_id, sent_at DESC);

-- No policy: only the server function can use this table
ALTER TABLE security_emails ENABLE ROW LEVEL SECURITY;

-- Ask before sending. Returns an id, or nothing when it is too soon:
-- the same alert at most every 15 minutes (a test every minute), and at most
-- 20 emails a day for one user.
CREATE OR REPLACE FUNCTION claim_security_email(p_user_id UUID, p_kind TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_id UUID;
BEGIN
    -- Two requests at the same time must not both pass
    PERFORM pg_advisory_xact_lock(hashtext('security_email' || p_user_id::text));
    DELETE FROM security_emails WHERE sent_at < NOW() - INTERVAL '30 days';

    IF EXISTS (
        SELECT 1 FROM security_emails
        WHERE user_id = p_user_id AND kind = p_kind
          AND sent_at > NOW() - CASE p_kind WHEN 'test' THEN INTERVAL '1 minute' ELSE INTERVAL '15 minutes' END
    ) OR (
        SELECT COUNT(*) FROM security_emails
        WHERE user_id = p_user_id AND sent_at > NOW() - INTERVAL '1 day'
    ) >= 20 THEN
        RETURN NULL;
    END IF;

    INSERT INTO security_emails (user_id, kind) VALUES (p_user_id, p_kind) RETURNING id INTO v_id;
    RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION claim_security_email(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION claim_security_email(UUID, TEXT) TO service_role;
GRANT SELECT, INSERT, DELETE ON security_emails TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
