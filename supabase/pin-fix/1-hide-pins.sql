-- Run first, in Supabase > SQL Editor. Stops the website sending out everyone's PIN.
-- Logging in keeps working. New sign-ups fail until the app update is live.
-- The PINs move to a private table the website can't reach, so this can be undone.
BEGIN;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE private.old_pins AS SELECT id, pin FROM public.users;
REVOKE ALL ON private.old_pins FROM PUBLIC, anon, authenticated;

ALTER TABLE public.users DROP COLUMN pin;

COMMIT;

-- Tell the API the column is gone.
NOTIFY pgrst, 'reload schema';
