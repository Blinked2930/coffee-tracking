-- Deletes the readable copy of everyone's PIN. Paste into Supabase > SQL Editor and run once.
-- Logging in keeps working: Supabase's sign-in system has its own, scrambled copy.
ALTER TABLE public.users DROP COLUMN IF EXISTS pin;
