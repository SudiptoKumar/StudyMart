-- Restricted runtime role for the app. Run once per Neon branch as the owner,
-- after 0000_fresh_neon.sql. Set the password separately in the Neon console
-- or with ALTER ROLE in a private session. Never commit the password.
-- The pooled DATABASE_URL in Vercel must use this role, never the owner.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sm_runtime') THEN
    CREATE ROLE sm_runtime LOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO sm_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sm_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO sm_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sm_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO sm_runtime;
